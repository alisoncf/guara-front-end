<script setup lang="ts">
// O usuário logado troca a própria senha. Continua logado depois: a API
// devolve uma sessão nova e encerra as outras.
import { computed, ref, watch } from 'vue';
import { Notify } from 'quasar';
import CampoSenha from './CampoSenha.vue';
import {
  DICA_SENHA,
  problemaSenha,
  trocarMinhaSenha,
} from 'src/services/api-senha';
import { useAuthStore } from 'src/stores/auth-store';
import { mensagemDeErro } from 'src/services/api-repo';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ (e: 'update:modelValue', aberto: boolean): void }>();

const atual = ref('');
const nova = ref('');
const repetida = ref('');
const salvando = ref(false);
const erroApi = ref('');

watch(
  () => props.modelValue,
  (aberto) => {
    if (!aberto) return;
    atual.value = '';
    nova.value = '';
    repetida.value = '';
    erroApi.value = '';
  }
);

const auth = useAuthStore();
const erroNova = computed(() =>
  nova.value
    ? problemaSenha(nova.value, {
        email: auth.get.email,
        username: auth.get.user,
        senhaAtual: atual.value,
      })
    : ''
);
const erroRepetida = computed(() =>
  repetida.value && repetida.value !== nova.value
    ? 'As senhas não conferem.'
    : ''
);
const podeSalvar = computed(
  () =>
    !!atual.value &&
    !!nova.value &&
    !erroNova.value &&
    repetida.value === nova.value
);

function fechar() {
  emit('update:modelValue', false);
}
async function salvar() {
  if (!podeSalvar.value || salvando.value) return;
  salvando.value = true;
  erroApi.value = '';
  try {
    await trocarMinhaSenha(atual.value, nova.value);
    Notify.create({
      type: 'positive',
      message: 'Senha trocada. Use a nova no próximo login.',
      position: 'top',
    });
    fechar();
  } catch (erro) {
    erroApi.value = mensagemDeErro(erro);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <q-dialog
    :model-value="modelValue"
    @update:model-value="(v) => emit('update:modelValue', v)"
  >
    <q-card style="width: 420px; max-width: 94vw">
      <q-toolbar>
        <q-icon name="key" size="24px" class="q-mr-sm" />
        <q-toolbar-title>Minha senha</q-toolbar-title>
        <q-btn icon="close" flat round dense v-close-popup />
      </q-toolbar>
      <q-form @submit.prevent="salvar">
        <q-card-section class="q-gutter-y-sm">
          <CampoSenha
            v-model="atual"
            label="Senha atual"
            autocomplete="current-password"
          />
          <CampoSenha v-model="nova" label="Senha nova" :erro="erroNova" />
          <CampoSenha
            v-model="repetida"
            label="Repita a senha nova"
            :erro="erroRepetida"
          />
          <div class="text-caption text-grey-7">
            {{ DICA_SENHA }} As outras sessões abertas com a sua conta serão
            encerradas.
          </div>
          <q-banner v-if="erroApi" dense rounded class="bg-red-1 text-negative">
            {{ erroApi }}
          </q-banner>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" @click="fechar" />
          <q-btn
            unelevated
            color="primary"
            label="Trocar senha"
            type="submit"
            :loading="salvando"
            :disable="!podeSalvar"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>
