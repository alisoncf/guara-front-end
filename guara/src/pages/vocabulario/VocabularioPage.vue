<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { listarPerfisCompletos } from 'src/services/api-vocabulario';
import {
  CampoVocabulario,
  PerfilVocabulario,
} from 'src/pages/objetos/vocabularioSchema';
import { tipos_fisicos, uriTipoFisico } from 'src/pages/objetos/manter-objeto';
import apiConfig from 'src/apiConfig';

// Página pública: mostra os campos de "Outros dados" de cada tipo de
// objeto, como estão descritos nos perfis do vocabulário.

const perfis = ref<PerfilVocabulario[]>([]);
const carregando = ref(true);
const erro = ref('');

const ORDEM_TIPOS = [
  ...tipos_fisicos.map((t) => uriTipoFisico(t.value)),
  apiConfig.dimension.Pessoa,
  apiConfig.dimension.Lugar,
  apiConfig.dimension.Tempo,
  apiConfig.dimension.Evento,
];
const URIS_FISICOS = new Set(tipos_fisicos.map((t) => uriTipoFisico(t.value)));
const URIS_DIMENSOES = new Set(Object.values(apiConfig.dimension));

interface LinhaCampo extends CampoVocabulario {
  origemRotulo: string; // tipo de onde o campo foi herdado ('' = do próprio)
}
interface Bloco {
  perfil: PerfilVocabulario;
  linhas: LinhaCampo[];
}

function rotuloDoTipo(uri: string): string {
  return perfis.value.find((p) => p.tipo === uri)?.rotulo || uri.split('#').pop() || uri;
}

// Campos herdados primeiro (com o tipo de origem), depois os do próprio
// perfil; inativos no fim.
function linhasDoPerfil(perfil: PerfilVocabulario): LinhaCampo[] {
  const linhas: LinhaCampo[] = [];
  const vistos = new Set<string>();
  for (const tipo of [...perfil.herdaDe, perfil.tipo]) {
    for (const p of perfis.value.filter((x) => x.tipo === tipo)) {
      for (const campo of p.campos) {
        if (vistos.has(campo.uri)) continue;
        vistos.add(campo.uri);
        linhas.push({
          ...campo,
          origemRotulo: tipo === perfil.tipo ? '' : rotuloDoTipo(tipo),
        });
      }
    }
  }
  return [
    ...linhas.filter((l) => l.situacao === 'ativo'),
    ...linhas.filter((l) => l.situacao !== 'ativo'),
  ];
}

function ordenar(blocos: Bloco[]): Bloco[] {
  const posicao = (uri: string) => {
    const i = ORDEM_TIPOS.indexOf(uri);
    return i === -1 ? ORDEM_TIPOS.length : i;
  };
  return blocos.sort(
    (a, b) =>
      posicao(a.perfil.tipo) - posicao(b.perfil.tipo) ||
      a.perfil.rotulo.localeCompare(b.perfil.rotulo)
  );
}
function blocos(filtro: (p: PerfilVocabulario) => boolean): Bloco[] {
  return ordenar(
    perfis.value.filter(filtro).map((perfil) => ({ perfil, linhas: linhasDoPerfil(perfil) }))
  );
}
// Subtipos (ex.: Filme) aparecem no grupo do tipo de que herdam.
function grupoDe(p: PerfilVocabulario): 'fisico' | 'dimensao' | 'outro' {
  const tipos = [p.tipo, ...p.herdaDe];
  if (tipos.some((t) => URIS_FISICOS.has(t))) return 'fisico';
  if (tipos.some((t) => URIS_DIMENSOES.has(t))) return 'dimensao';
  return 'outro';
}
const grupos = computed(() =>
  [
    { titulo: 'Tipos de objeto físico', blocos: blocos((p) => grupoDe(p) === 'fisico') },
    { titulo: 'Dimensões', blocos: blocos((p) => grupoDe(p) === 'dimensao') },
    { titulo: 'Outros tipos', blocos: blocos((p) => grupoDe(p) === 'outro') },
  ].filter((g) => g.blocos.length > 0)
);

function rotuloTipoDado(campo: CampoVocabulario): string {
  switch (campo.tipoDado) {
    case 'data':
      return 'Data';
    case 'numero':
      return 'Número';
    case 'duracao':
      return 'Duração';
    default:
      return campo.multilinha ? 'Texto longo' : 'Texto';
  }
}

onMounted(async () => {
  try {
    perfis.value = await listarPerfisCompletos();
  } catch (e: any) {
    erro.value =
      e?.response?.data?.message || 'Não foi possível carregar o vocabulário.';
  } finally {
    carregando.value = false;
  }
});
</script>

<template>
  <q-page padding class="vocabulario-page">
    <div class="text-h5 q-mb-sm">Vocabulário</div>
    <p class="text-body1 text-grey-8">
      Campos de "Outros dados" de cada tipo de objeto. Os valores são
      gravados no objeto com a propriedade indicada na coluna URI e podem ser
      consultados pelo SPARQL público, em
      <code>/api/sparql/vocabulario</code> (definições) e
      <code>/api/sparql/&lt;repositório&gt;</code> (valores).
    </p>

    <div v-if="carregando" class="q-pa-lg text-center">
      <q-spinner-dots size="lg" />
    </div>
    <q-banner v-else-if="erro" class="bg-red-1 text-negative">{{ erro }}</q-banner>

    <section v-for="grupo in grupos" :key="grupo.titulo" class="q-mt-lg">
      <div class="text-h6 q-mb-md">{{ grupo.titulo }}</div>
      <q-card
        v-for="bloco in grupo.blocos"
        :key="bloco.perfil.perfil"
        flat
        bordered
        class="q-mb-md"
      >
        <q-card-section class="q-pb-none">
          <div class="text-subtitle1 text-weight-medium">
            {{ bloco.perfil.rotulo }}
            <q-badge
              v-if="bloco.perfil.situacao !== 'ativo'"
              color="grey-6"
              label="inativo"
              class="q-ml-sm"
            />
          </div>
          <div v-if="bloco.perfil.herdaDe.length" class="text-caption text-grey-7">
            Herda os campos de:
            {{ bloco.perfil.herdaDe.map(rotuloDoTipo).join(', ') }}
          </div>
        </q-card-section>
        <q-card-section>
          <div v-if="bloco.linhas.length === 0" class="text-grey-7">
            Nenhum campo adicional definido para este tipo.
          </div>
          <q-markup-table v-else flat dense wrap-cells>
            <thead>
              <tr>
                <th class="text-left">Atributo</th>
                <th class="text-left">Tipo de valor</th>
                <th class="text-left">Descrição</th>
                <th class="text-left">URI</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="linha in bloco.linhas"
                :key="linha.uri"
                :class="{ 'text-grey-6': linha.situacao !== 'ativo' }"
              >
                <td>
                  {{ linha.rotulo }}
                  <q-badge
                    v-if="linha.situacao !== 'ativo'"
                    color="grey-6"
                    label="inativo"
                    class="q-ml-xs"
                  />
                  <div v-if="linha.origemRotulo" class="text-caption text-grey-7">
                    herdado de {{ linha.origemRotulo }}
                  </div>
                </td>
                <td>{{ rotuloTipoDado(linha) }}</td>
                <td>{{ linha.ajuda }}</td>
                <td class="vocabulario-uri">
                  <a :href="linha.uri" target="_blank" rel="noopener">{{ linha.uri }}</a>
                </td>
              </tr>
            </tbody>
          </q-markup-table>
        </q-card-section>
      </q-card>
    </section>
  </q-page>
</template>

<style scoped>
.vocabulario-page {
  max-width: 1100px;
  margin: 0 auto;
}
.vocabulario-uri {
  word-break: break-all;
  font-size: 0.85em;
}
</style>
