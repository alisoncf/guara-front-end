<script setup lang="ts">
// Campo de senha com o botão de mostrar/esconder.
import { ref } from 'vue';

defineProps<{
  modelValue: string;
  label: string;
  autocomplete?: string;
  erro?: string;
}>();
const emit = defineEmits<{ (e: 'update:modelValue', valor: string): void }>();
const visivel = ref(false);
</script>

<template>
  <q-input
    :model-value="modelValue"
    @update:model-value="(v) => emit('update:modelValue', String(v ?? ''))"
    :type="visivel ? 'text' : 'password'"
    :label="label"
    :autocomplete="autocomplete || 'new-password'"
    :error="!!erro"
    :error-message="erro"
    dense
    outlined
    no-error-icon
  >
    <template #append>
      <q-icon
        :name="visivel ? 'visibility_off' : 'visibility'"
        class="cursor-pointer"
        @click="visivel = !visivel"
      >
        <q-tooltip>{{ visivel ? 'Esconder' : 'Mostrar' }}</q-tooltip>
      </q-icon>
      <slot name="append" />
    </template>
  </q-input>
</template>
