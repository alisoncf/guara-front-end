<script setup lang="ts">
import {
  CampoVocabulario,
  dicaDoTipo,
  validarValor,
} from './vocabularioSchema';

// Desenha os campos de "Outros dados" que o chamador já calculou para o(s)
// tipo(s) do objeto (ver camposDosTipos em services/api-vocabulario.ts).
// Não conhece nenhum campo específico: tudo vem do perfil do tipo.
const props = defineProps<{
  // { uri da propriedade: valor }
  modelValue?: Record<string, string>;
  campos: CampoVocabulario[];
  // Só para a mensagem "nenhum tipo escolhido ainda".
  tipos: string[];
  somenteLeitura?: boolean;
  carregando?: boolean;
  erro?: string;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', valor: Record<string, string>): void;
}>();

function valorDoCampo(uri: string): string {
  return props.modelValue?.[uri] ?? '';
}
function atualizarCampo(uri: string, valor: string) {
  emit('update:modelValue', { ...(props.modelValue || {}), [uri]: valor });
}
function regras(campo: CampoVocabulario) {
  return [(v: string) => validarValor(campo.tipoDado, v) || true];
}
function dica(campo: CampoVocabulario): string {
  return [campo.ajuda, dicaDoTipo(campo.tipoDado)].filter((t) => t).join(' · ');
}
</script>

<template>
  <div v-if="erro" class="text-negative q-pa-md text-center">
    {{ erro }}
  </div>
  <div v-else-if="carregando" class="q-pa-md text-center">
    <q-spinner-dots size="md" />
  </div>
  <div v-else-if="tipos.length === 0" class="text-grey-7 q-pa-md text-center">
    Escolha ao menos um tipo na aba "Dados básicos" para ver os campos
    específicos daquele tipo.
  </div>
  <div v-else-if="campos.length === 0" class="text-grey-7 q-pa-md text-center">
    Nenhum campo adicional definido para o(s) tipo(s) escolhido(s).
  </div>
  <div v-else class="q-gutter-y-md">
    <q-input
      v-for="campo in campos"
      :key="campo.uri"
      :model-value="valorDoCampo(campo.uri)"
      @update:model-value="(v) => atualizarCampo(campo.uri, String(v ?? ''))"
      :label="campo.rotulo"
      :hint="dica(campo)"
      :rules="regras(campo)"
      :type="campo.multilinha ? 'textarea' : 'text'"
      :autogrow="campo.multilinha"
      lazy-rules
      outlined
      :readonly="somenteLeitura"
    />
  </div>
</template>
