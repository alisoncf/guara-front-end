<script setup lang="ts">
// Busca em linguagem natural na tela inicial (RF11). A IA só entende a
// pergunta: o que ela entendeu aparece como etiquetas, e tirar uma etiqueta
// reenvia só o formulário, sem chamar a IA de novo. O resultado vem do
// próprio acervo e é mostrado em mapa, linha do tempo ou cartões. A visão
// inicial é a que a busca indicou (`exibir`); os botões trocam de visão
// sempre que os registros encontrados tiverem lugares ou tempos, com ou
// sem IA.
import { computed, ref, watch } from 'vue';
import MapaLugares from 'src/components/MapaLugares.vue';
import LinhaDoTempo from 'src/components/LinhaDoTempo.vue';
import { Repositorio } from 'src/pages/tipos';
import {
  buscarNoAcervo,
  DimensaoBusca,
  DIMENSOES_BUSCA,
  ErroBusca,
  FormularioBusca,
  RegistroBusca,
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


const lugares = computed(() => resultado.value?.lugares ?? []);
const tempos = computed(() => resultado.value?.tempos ?? []);
const comCoordenadas = computed(() =>
  lugares.value.filter((r) => r.lat !== null && r.lon !== null)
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


// Resultado novo: abre na visão indicada pela busca, se ela existir.
watch(
  () => resultado.value,
  (novo) => {
    const indicada = novo?.exibir ?? 'cartoes';
    visao.value = visoes.value.some((v) => v.value === indicada) ? indicada : 'cartoes';
  }
);


// Trocou de repositório: o resultado anterior não vale mais.
watch(
  () => props.repositorio?.uri,
  () => {
    resultado.value = null;
    erro.value = '';
  }
);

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

      <MapaLugares
        v-if="visao === 'mapa'"
        :lugares="lugares"
        :registros="registrosPorUri"
        @abrir="abrir"
      />
      <LinhaDoTempo
        v-else-if="visao === 'linha_do_tempo'"
        :tempos="tempos"
        :registros="registrosPorUri"
        @abrir="abrir"
      />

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
.busca-cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 10px;
}
.busca-cartao:hover {
  border-color: var(--q-primary);
}
</style>
