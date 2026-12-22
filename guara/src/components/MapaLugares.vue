<script setup lang="ts">
// Mapa (Leaflet, OpenStreetMap) dos lugares de uma lista de registros:
// cada ponto abre a lista dos registros ligados a ele. Usado pela busca
// (BuscaAcervo) e por Explorar coleções.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RegistroBusca, RespostaDimensao } from 'src/services/api-busca';

const props = defineProps<{
  lugares: RespostaDimensao[];
  registros: Map<string, RegistroBusca>;
}>();
const emit = defineEmits<{ (e: 'abrir', registro: RegistroBusca): void }>();

const mapaRef = ref<HTMLDivElement | null>(null);
let mapa: L.Map | null = null;

const comCoordenadas = computed(() =>
  props.lugares.filter((r) => r.lat !== null && r.lon !== null)
);
const semCoordenadas = computed(() =>
  props.lugares.filter((r) => r.lat === null || r.lon === null)
);

function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function registrosDe(resposta: RespostaDimensao): RegistroBusca[] {
  return resposta.registros
    .map((uri) => props.registros.get(uri))
    .filter((r): r is RegistroBusca => !!r);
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

    // Um lugar que é ele mesmo o registro (lista de Lugares) abre direto.
    const registros = registrosDe(resposta).filter((r) => r.uri !== resposta.uri);
    const proprio = props.registros.get(resposta.uri);
    const conteudo = document.createElement('div');
    const titulo = document.createElement(proprio ? 'a' : 'strong');
    titulo.innerHTML = escaparHtml(resposta.titulo);
    if (proprio) {
      (titulo as HTMLAnchorElement).href = '#';
      titulo.className = 'text-weight-bold';
      titulo.addEventListener('click', (evento) => {
        evento.preventDefault();
        emit('abrir', proprio);
      });
    }
    conteudo.appendChild(titulo);
    if (registros.length) {
      const lista = document.createElement('ul');
      lista.className = 'mapa-popup-lista';
      registros.forEach((registro) => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = '#';
        link.textContent = registro.titulo;
        link.addEventListener('click', (evento) => {
          evento.preventDefault();
          emit('abrir', registro);
        });
        item.appendChild(link);
        lista.appendChild(item);
      });
      conteudo.appendChild(lista);
    }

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

onMounted(desenharMapa);
watch(() => [props.lugares, props.registros], desenharMapa, { flush: 'post' });
onBeforeUnmount(destruirMapa);
</script>

<template>
  <div>
    <div v-if="comCoordenadas.length" ref="mapaRef" class="mapa-lugares"></div>
    <div v-else class="text-body2 text-grey-7 q-pa-md">
      Nenhum destes registros tem lugar com coordenadas cadastradas.
    </div>
    <div v-if="semCoordenadas.length" class="text-caption text-grey-7 q-mt-xs">
      Sem coordenadas cadastradas:
      {{ semCoordenadas.map((r) => r.titulo).join(', ') }}.
    </div>
  </div>
</template>

<style scoped>
.mapa-lugares {
  height: 420px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #e3e5ee;
  z-index: 0;
}
:deep(.mapa-popup-lista) {
  margin: 6px 0 0;
  padding-left: 18px;
}
</style>
