<script setup lang="ts">
// Apresenta o endpoint SPARQL público do repositório (dados abertos):
// mostra números do acervo consultados ao vivo, a URL do endpoint,
// consultas de exemplo prontas para copiar (curl) e um botão para
// executá-las aqui mesmo.
import { computed, ref, watch } from 'vue';
import { copyToClipboard, Notify } from 'quasar';
import { Repositorio } from 'src/pages/tipos';

const props = defineProps<{ repositorio: Repositorio }>();

// URL pública (a que pesquisadores usam de fora). O navegador, porém,
// consulta pelo caminho relativo "/sparql/..." da mesma origem - em
// desenvolvimento, o devServer.proxy do quasar.config.js repassa.
const URL_PUBLICA = 'https://guara.ueg.br/sparql';

const PREFIXOS = `PREFIX obj: <http://guara.ueg.br/ontologias/v1/objetos#>
PREFIX dcterms: <http://purl.org/dc/terms/>
PREFIX geo: <http://www.opengis.net/ont/geosparql#>
`;

const exemplos = [
  {
    id: 'tipos',
    rotulo: 'O que há no acervo',
    descricao: 'Conta os recursos por tipo (objetos, pessoas, lugares, eventos…).',
    query: `${PREFIXOS}
SELECT ?tipo (COUNT(?s) AS ?total)
WHERE { ?s a ?tipo }
GROUP BY ?tipo
ORDER BY DESC(?total)`,
  },
  {
    id: 'eventos',
    rotulo: 'Eventos e onde acontecem',
    descricao: 'Relaciona cada evento ao lugar e ao tempo descritos no acervo.',
    query: `${PREFIXOS}
SELECT ?titulo ?onde ?quando
WHERE {
  ?evento a obj:Evento ; dcterms:title ?titulo .
  OPTIONAL { ?evento obj:onde/dcterms:title ?onde }
  OPTIONAL { ?evento obj:quando/dcterms:title ?quando }
}
LIMIT 20`,
  },
  {
    id: 'lugares',
    rotulo: 'Lugares georreferenciados',
    descricao: 'Coordenadas prontas para levar a um mapa (QGIS, Leaflet, planilha…).',
    query: `${PREFIXOS}
SELECT ?nome ?lat ?lon
WHERE {
  ?lugar a obj:Lugar ; dcterms:title ?nome ;
         geo:lat ?lat ; geo:lon ?lon .
}
LIMIT 20`,
  },
];

const exemploId = ref(exemplos[0].id);
const exemplo = computed(
  () => exemplos.find((e) => e.id === exemploId.value) || exemplos[0]
);

const urlPublica = computed(
  () => `${URL_PUBLICA}/${encodeURIComponent(props.repositorio.nome)}`
);
const urlLocal = computed(
  () => `/sparql/${encodeURIComponent(props.repositorio.nome)}`
);

// Consulta em uma linha só, pra caber num comando de terminal.
function compactar(q: string) {
  return q.replace(/\s+/g, ' ').trim();
}

const comandoCurl = computed(
  () =>
    `curl -G ${urlPublica.value} -H "Accept: text/csv" ` +
    `--data-urlencode "query=${compactar(exemplo.value.query).replace(/"/g, '\\"')}"`
);

function linkDownload(formato: 'csv' | 'json') {
  const params = new URLSearchParams({
    query: exemplo.value.query,
    format: formato,
  });
  return `${urlPublica.value}?${params.toString()}`;
}

type Binding = Record<string, { type: string; value: string }>;
interface ResultadoSparql {
  head: { vars: string[] };
  results: { bindings: Binding[] };
}

async function consultar(query: string): Promise<ResultadoSparql> {
  const params = new URLSearchParams({ query });
  const resp = await fetch(`${urlLocal.value}?${params.toString()}`, {
    headers: { Accept: 'application/sparql-results+json' },
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

// Encurta URIs para a parte depois de # ou da última /.
function rotuloValor(v: { type: string; value: string }) {
  if (v.type !== 'uri') return v.value;
  const m = v.value.match(/[#/]([^#/]+)$/);
  return m ? m[1] : v.value;
}

// ---- Números ao vivo do acervo ----
const TIPOS_DESTAQUE: Record<string, { rotulo: string; icone: string }> = {
  ObjetoFisico: { rotulo: 'objetos físicos', icone: 'inventory_2' },
  ObjetoDimensional: { rotulo: 'objetos dimensionais', icone: 'hub' },
  Pessoa: { rotulo: 'pessoas', icone: 'person' },
  Lugar: { rotulo: 'lugares', icone: 'place' },
  Evento: { rotulo: 'eventos', icone: 'event' },
};
const totalTriplas = ref<number | null>(null);
const contagens = ref<{ rotulo: string; icone: string; total: number }[]>([]);

async function carregarNumeros() {
  totalTriplas.value = null;
  contagens.value = [];
  try {
    const [triplas, tipos] = await Promise.all([
      consultar('SELECT (COUNT(*) AS ?n) WHERE { ?s ?p ?o }'),
      consultar('SELECT ?tipo (COUNT(?s) AS ?n) WHERE { ?s a ?tipo } GROUP BY ?tipo'),
    ]);
    totalTriplas.value = Number(triplas.results.bindings[0]?.n?.value ?? 0);
    contagens.value = tipos.results.bindings
      .map((b) => {
        const info = TIPOS_DESTAQUE[rotuloValor(b.tipo)];
        return info ? { ...info, total: Number(b.n.value) } : null;
      })
      .filter((c): c is { rotulo: string; icone: string; total: number } => !!c)
      .sort((a, b) => b.total - a.total);
  } catch {
    // Endpoint fora do ar: a seção continua útil sem os números.
  }
}

// ---- Execução da consulta de exemplo ----
const executando = ref(false);
const erro = ref('');
const resultado = ref<ResultadoSparql | null>(null);

const colunas = computed(() =>
  (resultado.value?.head.vars || []).map((v) => ({
    name: v,
    label: `?${v}`,
    field: (row: Binding) => (row[v] ? rotuloValor(row[v]) : ''),
    align: 'left' as const,
  }))
);

// q-table precisa de uma chave única por linha.
const linhas = computed(() =>
  (resultado.value?.results.bindings || []).map((b, i) => ({ ...b, __i: i }))
);

async function executar() {
  executando.value = true;
  erro.value = '';
  try {
    resultado.value = await consultar(exemplo.value.query);
  } catch (e) {
    resultado.value = null;
    erro.value = `Não foi possível consultar o endpoint (${(e as Error).message}).`;
  } finally {
    executando.value = false;
  }
}

function copiar(texto: string, oQue: string) {
  copyToClipboard(texto).then(() =>
    Notify.create({ message: `${oQue} copiado.`, color: 'primary', position: 'top', timeout: 1200 })
  );
}

watch(exemploId, () => {
  resultado.value = null;
  erro.value = '';
});
watch(
  () => props.repositorio.nome,
  () => {
    resultado.value = null;
    erro.value = '';
    carregarNumeros();
  },
  { immediate: true }
);
</script>

<template>
  <div class="sparql">
    <div class="sparql-badge">Dados abertos · Linked Data</div>
    <div class="text-h6 text-weight-bold">
      Consulte o acervo de {{ repositorio.nome }} com SPARQL
    </div>
    <p class="text-body2 text-grey-8 sparql-intro">
      Tudo o que é catalogado no Guará é guardado como um grafo RDF e fica
      disponível num endpoint SPARQL público, sem login. Pesquisadores,
      outras instituições e ferramentas como Python, R, QGIS ou planilhas
      podem cruzar estes dados com Wikidata, IBGE e outras bases abertas.
    </p>

    <div v-if="totalTriplas !== null" class="sparql-numeros">
      <div class="sparql-numero sparql-numero--destaque">
        <q-icon name="share" size="18px" />
        <b>{{ totalTriplas.toLocaleString('pt-BR') }}</b> triplas RDF
      </div>
      <div v-for="c in contagens" :key="c.rotulo" class="sparql-numero">
        <q-icon :name="c.icone" size="18px" />
        <b>{{ c.total.toLocaleString('pt-BR') }}</b> {{ c.rotulo }}
      </div>
    </div>

    <div class="sparql-endpoint">
      <q-icon name="link" size="20px" color="primary" />
      <code class="sparql-endpoint-url">{{ urlPublica }}</code>
      <q-btn flat dense round icon="content_copy" size="sm" @click="copiar(urlPublica, 'Endpoint')">
        <q-tooltip>Copiar endpoint</q-tooltip>
      </q-btn>
    </div>

    <q-btn-toggle
      v-model="exemploId"
      no-caps
      rounded
      unelevated
      toggle-color="primary"
      color="grey-2"
      text-color="grey-9"
      class="sparql-exemplos"
      :options="exemplos.map((e) => ({ label: e.rotulo, value: e.id }))"
    />
    <div class="text-caption text-grey-7 q-mt-sm">{{ exemplo.descricao }}</div>

    <div class="sparql-codigo">
      <div class="sparql-codigo-cab">
        <span>Consulta</span>
        <q-btn flat dense no-caps size="sm" icon="content_copy" label="Copiar" @click="copiar(exemplo.query, 'Consulta')" />
      </div>
      <pre>{{ exemplo.query }}</pre>
    </div>

    <div class="sparql-codigo">
      <div class="sparql-codigo-cab">
        <span>No terminal</span>
        <q-btn flat dense no-caps size="sm" icon="content_copy" label="Copiar" @click="copiar(comandoCurl, 'Comando')" />
      </div>
      <pre class="sparql-curl">{{ comandoCurl }}</pre>
    </div>

    <div class="sparql-acoes">
      <q-btn unelevated rounded color="primary" icon="play_arrow" label="Executar aqui" :loading="executando" @click="executar" />
      <q-btn outline rounded color="primary" icon="download" label="CSV" :href="linkDownload('csv')" target="_blank" rel="noopener" />
      <q-btn outline rounded color="primary" icon="data_object" label="JSON" :href="linkDownload('json')" target="_blank" rel="noopener" />
    </div>

    <div v-if="erro" class="text-negative text-body2 q-mt-md">{{ erro }}</div>
    <q-table
      v-if="resultado"
      class="q-mt-md sparql-tabela"
      flat
      bordered
      dense
      :rows="linhas"
      :columns="colunas"
      row-key="__i"
      :rows-per-page-options="[10, 20, 0]"
      no-data-label="A consulta não retornou resultados."
    />
  </div>
</template>

<style scoped>
.sparql {
  text-align: left;
}
.sparql-badge {
  display: inline-block;
  margin-bottom: 10px;
  padding: 4px 14px;
  border-radius: 999px;
  background: rgba(36, 55, 156, 0.1);
  color: #24379c;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.sparql-intro {
  max-width: 720px;
  line-height: 1.6;
}
.sparql-numeros {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 16px 0;
}
.sparql-numero {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #f7f7fb;
  border: 1px solid #ebebf2;
  font-size: 0.85rem;
  color: #333;
}
.sparql-numero--destaque {
  background: rgba(244, 148, 30, 0.12);
  border-color: rgba(244, 148, 30, 0.4);
  color: #8a4b05;
}
.sparql-endpoint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0 20px;
  padding: 10px 14px;
  border-radius: 10px;
  background: #f0f2fb;
  border: 1px solid #dfe3f5;
}
.sparql-endpoint-url {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 0.95rem;
  color: #16255a;
}
.sparql-exemplos {
  flex-wrap: wrap;
}
.sparql-codigo {
  margin-top: 14px;
  border-radius: 10px;
  overflow: hidden;
  background: #0b1533;
  color: #e6e9f5;
}
.sparql-codigo-cab {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 6px 4px 14px;
  background: #16255a;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #ffd77a;
}
.sparql-codigo pre {
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  font-size: 0.82rem;
  line-height: 1.5;
}
.sparql-curl {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.sparql-acoes {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}
.sparql-tabela {
  max-width: 100%;
}
</style>
