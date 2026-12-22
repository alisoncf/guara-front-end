<script setup lang="ts">
// Relações centrais do Guará (quem, o quê, onde, quando) dentro da tela do
// objeto: as ligações atuais aparecem como etiquetas, e cada linha tem uma
// busca já filtrada pela dimensão certa. Se a busca não acha nada, dá para
// criar o objeto ali mesmo, só com o título, e ele já fica ligado.
// Embaixo, "Aparece em": os registros que apontam para este objeto.
import { computed, ref, watch } from 'vue';
import { Dialog } from 'quasar';
import {
  DimMapping,
  objetoDimensionalVazio,
  ONDE,
  OQUE,
  QUANDO,
  QUEM,
  Relacao,
  Tripla,
} from './manter-objeto';
import {
  gravarObjetoDim,
  ligarRelacao,
  pesquisarObjetosDim,
  pesquisarRelacoes,
  removerRelacao,
} from 'src/services/api-objeto-dim';
import { useAuthStore } from 'src/stores/auth-store';
import { FuncaoComCallback, textoAposUltimoChar } from '../funcoes';

const props = defineProps<{
  objetoUri: string; // URI completa; vazia enquanto o objeto não foi salvo
  somenteLeitura: boolean;
  dimensaoObjeto?: string; // 'Pessoa', 'Lugar', ... (vazio para objeto físico)
}>();
const emit = defineEmits<{
  (e: 'abrir', uri: string): void;
}>();

const authStore = useAuthStore();

interface Linha {
  chave: string;
  relacao: Relacao;
  dimensao: string;
  rotulo: string;
  icone: string;
  cor: string;
}
// Mesmas cores e ícones da lista de objetos dimensionais.
const LINHAS: Linha[] = [
  { chave: 'quem', relacao: QUEM, dimensao: 'Pessoa', rotulo: 'Quem', icone: 'person', cor: '#2a78d6' },
  { chave: 'oque', relacao: OQUE, dimensao: 'Evento', rotulo: 'O quê', icone: 'event', cor: '#eb6834' },
  { chave: 'onde', relacao: ONDE, dimensao: 'Lugar', rotulo: 'Onde', icone: 'place', cor: '#1baf7a' },
  { chave: 'quando', relacao: QUANDO, dimensao: 'Tempo', rotulo: 'Quando', icone: 'schedule', cor: '#eda100' },
];
const URIS_CENTRAIS = LINHAS.map((l) => l.relacao.uri);

function rotuloLinha(linha: Linha): string {
  // Entre dois lugares, "onde" quer dizer "fica em".
  return linha.chave === 'onde' && props.dimensaoObjeto === 'Lugar' ? 'Fica em' : linha.rotulo;
}

interface Ligacao {
  uri: string;
  titulo: string;
  tripla: Tripla;
}
const relacoes = ref<Tripla[]>([]);

async function carregar() {
  relacoes.value = props.objetoUri ? await pesquisarRelacoes(props.objetoUri) : [];
}
watch(() => props.objetoUri, carregar, { immediate: true });

function valorDe(t: Tripla): string {
  const v = t.valor as unknown as { value?: string } | string;
  return typeof v === 'string' ? v : v?.value || '';
}
function propriedadeDe(t: Tripla): string {
  const p = t.propriedade as unknown as { value?: string } | string;
  return typeof p === 'string' ? p : p?.value || '';
}
function tituloDe(t: Tripla): string {
  const titulo = t.titulo as unknown as { value?: string } | string;
  const texto = typeof titulo === 'string' ? titulo : titulo?.value;
  return texto || textoAposUltimoChar(valorDe(t), '#');
}
function direcaoDe(t: Tripla): string {
  return (t as unknown as { direcao?: string }).direcao || '';
}

function ligacoes(linha: Linha): Ligacao[] {
  return relacoes.value
    .filter((t) => direcaoDe(t) === 'direta' && propriedadeDe(t) === linha.relacao.uri)
    .map((t) => ({ uri: valorDe(t), titulo: tituloDe(t), tripla: t }))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

// "Aparece em": quem aponta para este objeto por uma relação central.
const apareceEm = computed(() => {
  const vistos = new Map<string, { uri: string; titulo: string; dimensional: boolean }>();
  relacoes.value
    .filter((t) => direcaoDe(t) === 'inversa' && URIS_CENTRAIS.includes(propriedadeDe(t)))
    .forEach((t) => {
      const uri = valorDe(t);
      if (!vistos.has(uri)) {
        vistos.set(uri, { uri, titulo: tituloDe(t), dimensional: !!t.tipoDimensao });
      }
    });
  return [...vistos.values()].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
});

// ---- Busca e criação rápida, por linha

interface Opcao {
  label: string;
  value: string; // URI, ou '' para "criar"
  caption?: string;
  criar?: string; // título a criar
}
const opcoes = ref<Record<string, Opcao[]>>({});
const ocupado = ref<Record<string, boolean>>({});

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

async function filtrar(linha: Linha, valor: string, atualizar: FuncaoComCallback) {
  const texto = valor.trim();
  const busca = objetoDimensionalVazio();
  busca.descricao = texto;
  busca.tipo = DimMapping(linha.dimensao);
  const ja = new Set(ligacoes(linha).map((l) => l.uri));
  const achados = (await pesquisarObjetosDim(busca)).filter(
    (o) => o.obj !== props.objetoUri && !ja.has(o.obj)
  );
  const alvo = semAcento(texto);
  // Título que começa com o texto primeiro, depois o que contém, depois o
  // que só casou pelo resumo ou pela descrição.
  const peso = (titulo: string) => {
    const t = semAcento(titulo);
    return t.startsWith(alvo) ? 0 : t.includes(alvo) ? 1 : 2;
  };
  achados.sort((a, b) => peso(a.titulo) - peso(b.titulo) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
  const lista: Opcao[] = achados.slice(0, 20).map((o) => ({
    label: o.titulo,
    value: o.obj,
    caption: o.lugarMaior ? `Fica em ${o.lugarMaior}` : undefined,
  }));
  const igual = achados.some((o) => semAcento(o.titulo) === alvo);
  if (texto.length >= 2 && !igual) {
    lista.push({ label: `Criar "${texto}" como ${linha.dimensao}`, value: '', criar: texto });
  }
  atualizar(() => {
    opcoes.value[linha.chave] = lista;
  });
}

// Cria um objeto da dimensão da linha; devolve a URI, ou '' se falhou.
async function criarObjeto(linha: Linha, titulo: string, resumo = ''): Promise<string> {
  const novo = {
    ...objetoDimensionalVazio(),
    titulo,
    resumo,
    tipo: DimMapping(linha.dimensao),
  };
  const resposta = await gravarObjetoDim(novo).catch(() => null);
  if (!resposta?.id) return '';
  return `${authStore.get.repositorio_conectado.uri}#${resposta.id}`;
}
async function ligar(linha: Linha, uri: string): Promise<boolean> {
  const ok = await ligarRelacao({
    prefixo: '',
    id: props.objetoUri,
    propriedade: linha.relacao.uri,
    valor: uri,
    complemento: '',
    tipo_recurso: 'uri',
    titulo: '',
    propriedade_abreviada: linha.chave,
  });
  if (ok) await carregar();
  return ok;
}

async function escolher(linha: Linha, opcao: Opcao | null) {
  if (!opcao || !props.objetoUri) return;
  ocupado.value[linha.chave] = true;
  try {
    const uri = opcao.criar ? await criarObjeto(linha, opcao.criar) : opcao.value;
    if (uri) await ligar(linha, uri);
  } finally {
    ocupado.value[linha.chave] = false;
  }
}

// ---- "+": novo objeto da dimensão, com título e resumo, já ligado

const novo = ref({
  aberto: false,
  linha: LINHAS[0],
  titulo: '',
  resumo: '',
  salvando: false,
});
// Objetos da dimensão com título parecido, para não criar repetido.
const parecidos = ref<{ uri: string; titulo: string }[]>([]);
let buscaParecidos = 0;

function abrirNovo(linha: Linha) {
  novo.value = { aberto: true, linha, titulo: '', resumo: '', salvando: false };
  parecidos.value = [];
}
async function procurarParecidos() {
  const texto = novo.value.titulo.trim();
  const pedido = ++buscaParecidos;
  if (texto.length < 3) {
    parecidos.value = [];
    return;
  }
  const busca = objetoDimensionalVazio();
  busca.descricao = texto;
  busca.tipo = DimMapping(novo.value.linha.dimensao);
  const ja = new Set(ligacoes(novo.value.linha).map((l) => l.uri));
  const achados = await pesquisarObjetosDim(busca);
  if (pedido !== buscaParecidos) return;
  const alvo = semAcento(texto);
  parecidos.value = achados
    .filter((o) => o.obj !== props.objetoUri && !ja.has(o.obj))
    .filter((o) => semAcento(o.titulo).includes(alvo) || alvo.includes(semAcento(o.titulo)))
    .slice(0, 5)
    .map((o) => ({ uri: o.obj, titulo: o.titulo }));
}
async function ligarParecido(uri: string) {
  novo.value.salvando = true;
  try {
    if (await ligar(novo.value.linha, uri)) novo.value.aberto = false;
  } finally {
    novo.value.salvando = false;
  }
}
async function criarELigar(abrirDepois: boolean) {
  const titulo = novo.value.titulo.trim();
  if (!titulo) return;
  novo.value.salvando = true;
  try {
    const uri = await criarObjeto(novo.value.linha, titulo, novo.value.resumo.trim());
    if (!uri) return;
    if (await ligar(novo.value.linha, uri)) {
      novo.value.aberto = false;
      if (abrirDepois) emit('abrir', uri);
    }
  } finally {
    novo.value.salvando = false;
  }
}

function desligar(linha: Linha, ligacao: Ligacao) {
  Dialog.create({
    title: 'Desligar',
    message: `Tirar "${ligacao.titulo}" de ${rotuloLinha(linha)}? O objeto ${ligacao.titulo} continua no acervo.`,
    cancel: true,
    persistent: true,
  }).onOk(async () => {
    const ok = await removerRelacao({
      prefixo: '',
      id: props.objetoUri,
      propriedade: linha.relacao.uri,
      valor: ligacao.uri,
      complemento: '',
      tipo_recurso: 'uri',
      titulo: '',
      propriedade_abreviada: linha.chave,
    });
    if (ok) await carregar();
  });
}

defineExpose({ carregar });
</script>

<template>
  <div class="relacoes-centrais">
    <div class="text-subtitle2 text-weight-bold q-mb-xs">Relações centrais</div>
    <div v-if="!objetoUri" class="text-caption text-grey-7 q-mb-sm">
      Salve o objeto para ligá-lo a pessoas, eventos, lugares e tempos.
    </div>

    <template v-else>
      <div v-for="linha in LINHAS" :key="linha.chave" class="relacoes-linha">
        <div class="relacoes-rotulo" :style="{ color: linha.cor }">
          <q-icon :name="linha.icone" size="18px" class="q-mr-xs" />
          {{ rotuloLinha(linha) }}
        </div>
        <div class="relacoes-valores">
          <q-chip
            v-for="ligacao in ligacoes(linha)"
            :key="ligacao.uri"
            dense
            :removable="!somenteLeitura"
            clickable
            text-color="white"
            :style="{ backgroundColor: linha.cor }"
            @click="emit('abrir', ligacao.uri)"
            @remove="desligar(linha, ligacao)"
          >
            {{ ligacao.titulo }}
            <q-tooltip>Abrir {{ ligacao.titulo }}</q-tooltip>
          </q-chip>
          <span
            v-if="somenteLeitura && ligacoes(linha).length === 0"
            class="text-caption text-grey-6"
            >—</span
          >
          <q-select
            v-if="!somenteLeitura"
            :model-value="null"
            :options="opcoes[linha.chave] || []"
            :loading="ocupado[linha.chave]"
            :disable="ocupado[linha.chave]"
            dense
            outlined
            use-input
            hide-selected
            input-debounce="300"
            :placeholder="`Buscar ou criar ${linha.dimensao.toLowerCase()}`"
            class="relacoes-busca"
            @filter="(v: string, upd: FuncaoComCallback) => filtrar(linha, v, upd)"
            @update:model-value="(o: Opcao | null) => escolher(linha, o)"
          >
            <template v-slot:option="scope">
              <q-item v-bind="scope.itemProps">
                <q-item-section avatar v-if="scope.opt.criar">
                  <q-icon name="add_circle" color="green-8" />
                </q-item-section>
                <q-item-section>
                  <q-item-label :class="{ 'text-green-8': scope.opt.criar }">
                    {{ scope.opt.label }}
                  </q-item-label>
                  <q-item-label caption v-if="scope.opt.caption">{{ scope.opt.caption }}</q-item-label>
                </q-item-section>
              </q-item>
            </template>
            <template v-slot:no-option>
              <q-item>
                <q-item-section class="text-grey">Digite para buscar</q-item-section>
              </q-item>
            </template>
          </q-select>
          <q-btn
            v-if="!somenteLeitura"
            round
            dense
            unelevated
            size="sm"
            icon="add"
            text-color="white"
            :style="{ backgroundColor: linha.cor }"
            class="q-ml-xs"
            :disable="ocupado[linha.chave]"
            @click="abrirNovo(linha)"
          >
            <q-tooltip>Novo {{ linha.dimensao.toLowerCase() }}</q-tooltip>
          </q-btn>
        </div>
      </div>

      <div v-if="apareceEm.length" class="q-mt-sm">
        <div class="text-caption text-grey-8">Aparece em ({{ apareceEm.length }})</div>
        <q-chip
          v-for="item in apareceEm"
          :key="item.uri"
          dense
          outline
          color="grey-8"
          :clickable="item.dimensional"
          icon="link"
          @click="item.dimensional && emit('abrir', item.uri)"
        >
          {{ item.titulo }}
        </q-chip>
      </div>
    </template>

    <!-- Novo objeto da dimensão, já ligado -->
    <q-dialog v-model="novo.aberto">
      <q-card style="width: 480px; max-width: 92vw">
        <q-card-section class="row items-center q-pb-none">
          <q-icon
            :name="novo.linha.icone"
            size="22px"
            class="q-mr-sm"
            :style="{ color: novo.linha.cor }"
          />
          <div class="text-subtitle1 text-weight-bold">
            Novo {{ novo.linha.dimensao.toLowerCase() }}
            <span class="text-grey-7 text-weight-regular">
              em {{ rotuloLinha(novo.linha) }}
            </span>
          </div>
        </q-card-section>
        <q-card-section class="q-gutter-y-sm">
          <q-input
            v-model="novo.titulo"
            label="Título"
            autofocus
            outlined
            dense
            debounce="300"
            @update:model-value="procurarParecidos"
            @keyup.enter="criarELigar(false)"
          />
          <q-banner
            v-if="parecidos.length"
            dense
            rounded
            class="bg-orange-1 text-orange-10"
          >
            Já existe no acervo — ligar em vez de criar?
            <div class="q-mt-xs">
              <q-chip
                v-for="p in parecidos"
                :key="p.uri"
                dense
                clickable
                icon="link"
                :disable="novo.salvando"
                @click="ligarParecido(p.uri)"
              >
                {{ p.titulo }}
              </q-chip>
            </div>
          </q-banner>
          <q-input
            v-model="novo.resumo"
            label="Resumo (opcional)"
            outlined
            dense
            autogrow
          />
          <div class="text-caption text-grey-7">
            O resto (descrição, datas, coordenadas…) pode ser completado depois,
            abrindo o {{ novo.linha.dimensao.toLowerCase() }}.
          </div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup :disable="novo.salvando" />
          <q-btn
            outline
            color="primary"
            label="Criar, ligar e abrir"
            :disable="!novo.titulo.trim()"
            :loading="novo.salvando"
            @click="criarELigar(true)"
          />
          <q-btn
            unelevated
            color="primary"
            label="Criar e ligar"
            :disable="!novo.titulo.trim()"
            :loading="novo.salvando"
            @click="criarELigar(false)"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<style scoped>
.relacoes-centrais {
  border: 1px solid #e3e5ee;
  border-radius: 8px;
  padding: 10px 12px;
  margin: 8px 0 12px;
}
.relacoes-linha {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 4px 0;
}
.relacoes-rotulo {
  flex: 0 0 90px;
  display: flex;
  align-items: center;
  font-weight: 600;
  padding-top: 6px;
}
.relacoes-valores {
  flex: 1 1 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
}
.relacoes-busca {
  min-width: 240px;
  flex: 1 1 240px;
  max-width: 420px;
}
</style>
