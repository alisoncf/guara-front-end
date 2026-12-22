<script setup lang="ts">
// Linha do tempo dos tempos de uma lista de registros. Usada pela busca
// (BuscaAcervo) e por Explorar coleções.
import { computed } from 'vue';
import { RegistroBusca, RespostaDimensao } from 'src/services/api-busca';

const props = defineProps<{
  tempos: RespostaDimensao[];
  registros: Map<string, RegistroBusca>;
}>();
const emit = defineEmits<{ (e: 'abrir', registro: RegistroBusca): void }>();

// Ordem: pela data de início do tempo (obj:dataInicio, AAAA, AAAA-MM ou
// AAAA-MM-DD), quando houver; senão pelo título: um ano ("1987") ou um mês
// ("Setembro"). Os que não têm nada disso vão para o fim.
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
const linha = computed(() =>
  [...props.tempos].sort((a, b) => {
    const [grupoA, valorA] = chaveDoTempo(a);
    const [grupoB, valorB] = chaveDoTempo(b);
    return (
      grupoA - grupoB ||
      valorA - valorB ||
      a.titulo.localeCompare(b.titulo, 'pt-BR')
    );
  })
);

// Registros ligados ao tempo (sem o próprio tempo, quando a lista é de
// Tempos: aí o título da entrada é que abre).
function registrosDe(resposta: RespostaDimensao): RegistroBusca[] {
  return resposta.registros
    .filter((uri) => uri !== resposta.uri)
    .map((uri) => props.registros.get(uri))
    .filter((r): r is RegistroBusca => !!r);
}
</script>

<template>
  <div v-if="!tempos.length" class="text-body2 text-grey-7 q-pa-md">
    Nenhum destes registros tem tempo cadastrado.
  </div>
  <q-timeline v-else color="primary" layout="dense" class="linha-do-tempo">
    <q-timeline-entry v-for="resposta in linha" :key="resposta.uri" icon="schedule">
      <template #title>
        <a
          v-if="registros.get(resposta.uri)"
          href="#"
          class="linha-titulo"
          @click.prevent="emit('abrir', registros.get(resposta.uri) as RegistroBusca)"
          >{{ resposta.titulo }}</a
        >
        <span v-else>{{ resposta.titulo }}</span>
      </template>
      <div class="linha-links">
        <a
          v-for="registro in registrosDe(resposta)"
          :key="registro.uri"
          href="#"
          @click.prevent="emit('abrir', registro)"
        >
          {{ registro.titulo }}
        </a>
      </div>
    </q-timeline-entry>
  </q-timeline>
</template>

<style scoped>
.linha-do-tempo {
  max-width: 640px;
}
.linha-titulo {
  color: inherit;
}
.linha-links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
}
</style>
