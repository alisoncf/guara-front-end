<script setup lang="ts">
// Escolha das coleções de um objeto: busca por nome, com a coleção mãe
// embaixo de cada opção, e as escolhidas como chips removíveis.
import { onMounted, ref } from 'vue';
import { useAuthStore } from 'src/stores/auth-store';
import { ClasseComum } from '../tipos';
import { FuncaoComCallback } from '../funcoes';
import { carregarListaColecoes, listaColecoes, rotuloColecao } from './colecoes-objeto';

const colecoes = defineModel<ClasseComum[]>({ required: true });
defineProps<{ somenteLeitura: boolean; dica?: string }>();

const authStore = useAuthStore();
const filtradas = ref<ClasseComum[]>([]);

onMounted(async () => {
  await carregarListaColecoes(authStore.get.repositorio_conectado?.uri || '');
  filtradas.value = listaColecoes.value;
});

function filtrar(valor: string, atualizar: FuncaoComCallback) {
  atualizar(() => {
    const busca = valor.toLocaleLowerCase();
    filtradas.value = busca
      ? listaColecoes.value.filter((c) =>
          rotuloColecao(c).toLocaleLowerCase().includes(busca)
        )
      : listaColecoes.value;
  });
}
function remover(colecao: ClasseComum) {
  colecoes.value = colecoes.value.filter((c) => c.uri !== colecao.uri);
}
</script>

<template>
  <div>
    <q-select
      v-if="!somenteLeitura"
      v-model="colecoes"
      :options="filtradas"
      :option-label="rotuloColecao"
      option-value="uri"
      label="Coleções"
      :hint="dica || 'Digite para procurar. Um objeto pode estar em mais de uma coleção.'"
      outlined
      multiple
      use-input
      input-debounce="200"
      hide-selected
      @filter="filtrar"
    >
      <template #prepend><q-icon name="folder_special" /></template>
      <template #option="scope">
        <q-item v-bind="scope.itemProps">
          <q-item-section>
            <q-item-label>{{ rotuloColecao(scope.opt) }}</q-item-label>
            <q-item-label caption v-if="scope.opt.mae_curta && scope.opt.mae_curta != '-'">
              em {{ scope.opt.mae_curta.replace(/_/g, ' ') }}
            </q-item-label>
          </q-item-section>
        </q-item>
      </template>
      <template #no-option>
        <q-item>
          <q-item-section class="text-grey">Nenhuma coleção com esse nome.</q-item-section>
        </q-item>
      </template>
    </q-select>
    <div v-else class="text-caption text-grey-8 q-mb-xs">Coleções</div>

    <div class="seletor-colecoes-chips">
      <q-chip
        v-for="colecao in colecoes"
        :key="colecao.uri"
        :removable="!somenteLeitura"
        color="primary"
        text-color="white"
        icon="folder_special"
        @remove="remover(colecao)"
      >
        {{ rotuloColecao(colecao) }}
      </q-chip>
      <span v-if="somenteLeitura && !colecoes.length" class="text-grey-7">
        Nenhuma coleção.
      </span>
    </div>
  </div>
</template>

<style scoped>
.seletor-colecoes-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 4px 0 8px;
}
</style>
