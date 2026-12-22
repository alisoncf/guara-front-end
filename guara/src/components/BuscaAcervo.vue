<script setup lang="ts">
// Busca em linguagem natural na tela inicial (RF11). A IA só entende a
// pergunta: o que ela entendeu aparece como etiquetas, e tirar uma etiqueta
// reenvia só o formulário, sem chamar a IA de novo. O resultado vem do
// próprio acervo e é mostrado em mapa, linha do tempo ou cartões. A visão
// inicial é a que a busca indicou (`exibir`); os botões trocam de visão
// sempre que os registros encontrados tiverem lugares ou tempos, com ou
// sem IA.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Repositorio } from 'src/pages/tipos';
import {
  buscarNoAcervo,
  DimensaoBusca,
  DIMENSOES_BUSCA,
  ErroBusca,
  FormularioBusca,
  RegistroBusca,
  RespostaDimensao,
  ResultadoBusca,
} from 'src/services/api-busca';

const props = defineProps<{ repositorio: Repositorio | null }>();
const emit = defineEmits<{
  (e: 'abrir-registro', registro: RegistroBusca): void;
}>();

const texto = ref('');
const carregando = ref(false);
const erro = ref('');
const resultado = ref<ResultadoBusca | null>(null);
const mapaRef = ref<HTMLDivElement | null>(null);
let mapa: L.Map | null = null;

type Visao = 'mapa' | 'linha_do_tempo' | 'cartoes';
const visao = ref<Visao>('cartoes');

const EXEMPLOS = [
  'Onde acontecem as festas do Divino?',
  'Quais folias acontecem em Pirenópolis?',
  'Quem participa da Cavalhada?',
];

const ROTULO_DIMENSAO: Record<DimensaoBusca, string> = {
  oque: 'O quê',
  quem: 'Quem',
  onde: 'Onde',
  quando: 'Quando',
};
const ROTULO_PERGUNTA: Record<string, string> = {
  oque: 'qual evento ou assunto',
  quem: 'quem',
  onde: 'onde',
  quando: 'quando',
  listar: 'listar registros',
};
const TIPOS: Record<string, { rotulo: string; icone: string }> = {
  registro: { rotulo: 'Objeto', icone: 'inventory_2' },
  evento: { rotulo: 'Evento', icone: 'celebration' },
  pessoa: { rotulo: 'Pessoa', icone: 'person' },
  lugar: { rotulo: 'Lugar', icone: 'place' },
  tempo: { rotulo: 'Tempo', icone: 'schedule' },
};

const etiquetas = computed(() => {
  const entendi = resultado.value?.entendi;
  if (!entendi) return [];
  return DIMENSOES_BUSCA.filter((d) => entendi[d]).map((d) => ({
    dimensao: d,
    rotulo: `${ROTULO_DIMENSAO[d]}: ${entendi[d]}`,
  }));
});

const registrosPorUri = computed(() => {
  const mapaRegistros = new Map<string, RegistroBusca>();
  resultado.value?.registros.forEach((r) => mapaRegistros.set(r.uri, r));
  return mapaRegistros;
});

function registrosDe(resposta: RespostaDimensao): RegistroBusca[] {
  return resposta.registros
    .map((uri) => registrosPorUri.value.get(uri))
    .filter((r): r is RegistroBusca => !!r);
}

const lugares = computed(() => resultado.value?.lugares ?? []);
const tempos = computed(() => resultado.value?.tempos ?? []);
const comCoordenadas = computed(() =>
  lugares.value.filter((r) => r.lat !== null && r.lon !== null)
);
const semCoordenadas = computed(() =>
  lugares.value.filter((r) => r.lat === null || r.lon === null)
);

// Visões possíveis para o resultado atual. Só aparecem os botões se houver
// mais de uma.
const visoes = computed(() => {
  const opcoes: { label: string; value: Visao; icon: string }[] = [];
  if (comCoordenadas.value.length) {
    opcoes.push({ label: 'Mapa', value: 'mapa', icon: 'map' });
  }
  if (tempos.value.length) {
    opcoes.push({ label: 'Linha do tempo', value: 'linha_do_tempo', icon: 'timeline' });
  }
  opcoes.push({ label: 'Cartões', value: 'cartoes', icon: 'grid_view' });
  return opcoes;
});

// Ordem da linha do tempo: pela data de início do tempo (obj:dataInicio,
// AAAA, AAAA-MM ou AAAA-MM-DD), quando houver; senão pelo título: um ano
// ("1987") ou um mês ("Setembro"). Os que não têm nada disso vão para o fim.
const MESES = [
  'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function chaveDoTempo(resposta: RespostaDimensao): [number, number] {
  const data = resposta.inicio?.match(/^(-?\d{1,4})(?:-(\d{2}))?/);
  if (data) return [0, Number(data[1]) * 100 + Number(data[2] ?? 0)];
  const ano = resposta.titulo.match(/\b(\d{3,4})\b/);
  if (ano) return [0, Number(ano[1]) * 100];
  const palavras = semAcento(resposta.titulo).split(/[^a-z]+/);
  const mes = MESES.findIndex((m) => palavras.includes(m));
  if (mes >= 0) return [1, mes];
  return [2, 0];
}
const linhaDoTempo = computed(() =>
  [...tempos.value].sort((a, b) => {
    const [grupoA, valorA] = chaveDoTempo(a);
    const [grupoB, valorB] = chaveDoTempo(b);
    return (
      grupoA - grupoB ||
      valorA - valorB ||
      a.titulo.localeCompare(b.titulo, 'pt-BR')
    );
  })
);

async function executar(
  entrada: { pergunta: string } | { formulario: FormularioBusca }
) {
  if (!props.repositorio?.uri) return;
  carregando.value = true;
  erro.value = '';
  try {
    resultado.value = await buscarNoAcervo(props.repositorio.uri, entrada);
  } catch (e) {
    erro.value = e instanceof ErroBusca ? e.message : String(e);
  } finally {
    carregando.value = false;
  }
}

function buscar() {
  const pergunta = texto.value.trim();
  if (pergunta) executar({ pergunta });
}

function usarExemplo(exemplo: string) {
  texto.value = exemplo;
  buscar();
}

// Tirar uma etiqueta: reenvia só o formulário corrigido.
function removerEtiqueta(dimensao: DimensaoBusca) {
  const entendi = resultado.value?.entendi;
  if (!entendi) return;
  executar({ formulario: { ...entendi, [dimensao]: null } });
}

function limpar() {
  texto.value = '';
  resultado.value = null;
  erro.value = '';
}

function abrir(registro: RegistroBusca) {
  emit('abrir-registro', registro);
}

// ---- mapa (Leaflet, OpenStreetMap)

function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function destruirMapa() {
  mapa?.remove();
  mapa = null;
}

function desenharMapa() {
  destruirMapa();
  if (!mapaRef.value || comCoordenadas.value.length === 0) return;

  mapa = L.map(mapaRef.value, { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(mapa);

  const pontos: L.LatLngExpression[] = [];
  comCoordenadas.value.forEach((resposta) => {
    const ponto: L.LatLngExpression = [resposta.lat as number, resposta.lon as number];
    pontos.push(ponto);

    const registros = registrosDe(resposta);
    const conteudo = document.createElement('div');
    conteudo.innerHTML =
      `<strong>${escaparHtml(resposta.titulo)}</strong>` +
      (registros.length ? '<ul class="busca-popup-lista"></ul>' : '');
    const lista = conteudo.querySelector('ul');
    registros.forEach((registro) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '#';
      link.textContent = registro.titulo;
      link.addEventListener('click', (evento) => {
        evento.preventDefault();
        abrir(registro);
      });
      item.appendChild(link);
      lista?.appendChild(item);
    });

    L.circleMarker(ponto, {
      radius: 9,
      color: '#16255a',
      weight: 2,
      fillColor: '#f4941e',
      fillOpacity: 0.9,
    })
      .bindPopup(conteudo)
      .bindTooltip(resposta.titulo)
      .addTo(mapa as L.Map);
  });

  if (pontos.length === 1) {
    mapa.setView(pontos[0], 11);
  } else {
    mapa.fitBounds(L.latLngBounds(pontos), { padding: [30, 30], maxZoom: 12 });
  }
}

// Resultado novo: abre na visão indicada pela busca, se ela existir.
watch(
  () => resultado.value,
  (novo) => {
    const indicada = novo?.exibir ?? 'cartoes';
    visao.value = visoes.value.some((v) => v.value === indicada) ? indicada : 'cartoes';
  }
);

watch(
  [() => resultado.value, visao],
  async () => {
    if (resultado.value && visao.value === 'mapa') {
      await nextTick();
      desenharMapa();
    } else {
      destruirMapa();
    }
  },
  { flush: 'post' }
);

// Trocou de repositório: o resultado anterior não vale mais.
watch(
  () => props.repositorio?.uri,
  () => {
    resultado.value = null;
    erro.value = '';
  }
);

onBeforeUnmount(destruirMapa);
</script>

<template>
  <div class="busca-acervo">
    <div class="text-h6 text-weight-bold">Pergunte ao acervo</div>
    <p class="text-body2 text-grey-8 q-mb-md">
      Escreva como você perguntaria a alguém. A resposta vem dos registros de
      {{ repositorio?.nome }}: a IA só ajuda a entender a pergunta.
    </p>

    <q-input
      v-model="texto"
      outlined
      rounded
      clearable
      maxlength="300"
      :loading="carregando"
      :disable="!repositorio"
      placeholder="Ex.: onde acontecem as festas do Divino?"
      @keyup.enter="buscar"
      @clear="limpar"
    >
      <template #prepend>
        <q-icon name="search" />
      </template>
      <template #append>
        <q-btn
          round
          dense
          flat
          icon="arrow_forward"
          aria-label="Buscar"
          :disable="!texto || carregando"
          @click="buscar"
        />
      </template>
    </q-input>

    <div v-if="!resultado && !carregando" class="busca-exemplos q-mt-sm">
      <span class="text-caption text-grey-7 q-mr-xs">Experimente:</span>
      <q-chip
        v-for="exemplo in EXEMPLOS"
        :key="exemplo"
        clickable
        outline
        dense
        color="primary"
        @click="usarExemplo(exemplo)"
      >
        {{ exemplo }}
      </q-chip>
    </div>

    <q-banner v-if="erro" dense rounded class="bg-red-1 text-negative q-mt-md">
      <template #avatar><q-icon name="error_outline" /></template>
      {{ erro }}
    </q-banner>

    <div v-if="resultado" class="busca-resultado q-mt-md">
      <!-- O que a busca entendeu -->
      <div class="busca-entendi">
        <span class="text-caption text-grey-7 q-mr-xs">Entendi:</span>
        <q-chip dense square color="grey-3" text-color="grey-9" icon="help_outline">
          Pergunta: {{ ROTULO_PERGUNTA[resultado.entendi.pergunta] }}
        </q-chip>
        <q-chip
          v-for="etiqueta in etiquetas"
          :key="etiqueta.dimensao"
          dense
          removable
          color="primary"
          text-color="white"
          :disable="carregando"
          @remove="removerEtiqueta(etiqueta.dimensao)"
        >
          {{ etiqueta.rotulo }}
        </q-chip>
      </div>
      <div v-if="resultado.origem === 'sem_ia'" class="text-caption text-grey-7 q-mt-xs">
        A IA não estava disponível agora: busquei pelas palavras da pergunta.
      </div>

      <p class="text-body1 q-mt-sm q-mb-md">{{ resultado.resumo }}</p>

      <q-btn-toggle
        v-if="visoes.length > 1"
        v-model="visao"
        :options="visoes"
        no-caps
        rounded
        unelevated
        toggle-color="primary"
        color="grey-2"
        text-color="grey-9"
        class="q-mb-md"
      />

      <!-- Mapa -->
      <template v-if="visao === 'mapa'">
        <div ref="mapaRef" class="busca-mapa"></div>
        <div v-if="semCoordenadas.length" class="text-caption text-grey-7 q-mt-xs">
          Sem coordenadas cadastradas:
          {{ semCoordenadas.map((r) => r.titulo).join(', ') }}.
        </div>
      </template>

      <!-- Linha do tempo -->
      <q-timeline
        v-else-if="visao === 'linha_do_tempo'"
        color="primary"
        layout="dense"
        class="busca-linha"
      >
        <q-timeline-entry
          v-for="resposta in linhaDoTempo"
          :key="resposta.uri"
          :title="resposta.titulo"
          icon="schedule"
        >
          <div class="busca-links">
            <a
              v-for="registro in registrosDe(resposta)"
              :key="registro.uri"
              href="#"
              @click.prevent="abrir(registro)"
            >
              {{ registro.titulo }}
            </a>
          </div>
        </q-timeline-entry>
      </q-timeline>

      <!-- Registros (cartões; nos outros modos, abaixo do mapa ou da linha) -->
      <div
        v-if="resultado.registros.length"
        class="text-subtitle2 text-weight-bold q-mt-md q-mb-sm"
      >
        {{ visao === 'cartoes' ? 'Registros' : 'Todos os registros encontrados' }}
      </div>
      <div class="busca-cartoes">
        <q-card
          v-for="registro in resultado.registros"
          :key="registro.uri"
          flat
          bordered
          class="busca-cartao cursor-pointer"
          @click="abrir(registro)"
        >
          <q-card-section class="row items-center no-wrap q-gutter-sm">
            <q-icon
              :name="TIPOS[registro.tipo]?.icone ?? 'inventory_2'"
              color="primary"
              size="22px"
            />
            <div class="col">
              <div class="text-body2 text-weight-medium">{{ registro.titulo }}</div>
              <div class="text-caption text-grey-7">
                {{ TIPOS[registro.tipo]?.rotulo ?? 'Registro' }}
              </div>
            </div>
            <q-icon name="chevron_right" color="grey-6" />
          </q-card-section>
        </q-card>
      </div>
    </div>
  </div>
</template>

<style scoped>
.busca-acervo {
  text-align: left;
}
.busca-exemplos,
.busca-entendi {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}
.busca-mapa {
  height: 380px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #e3e5ee;
  z-index: 0;
}
.busca-linha {
  max-width: 640px;
}
.busca-links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
}
.busca-cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 10px;
}
.busca-cartao:hover {
  border-color: var(--q-primary);
}
:deep(.busca-popup-lista) {
  margin: 6px 0 0;
  padding-left: 18px;
}
</style>
