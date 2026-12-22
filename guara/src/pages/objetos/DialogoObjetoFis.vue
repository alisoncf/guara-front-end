<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  atualizarObjetoFisico,
  gravarObjetoFisico,
} from 'src/services/objeto-fisico-api';
import {
  abaInicialObjeto,
  AbaObjeto,
  mostrarPopUpObjetoDim,
  mostrarPopUpObjetoFis,
  objetoDimensionalVazio,
  ObjetoFisico,
  somenteLeituraObjeto,
  tipos_fisicos,
  uriTipoFisico,
  usuarioAdminLogado,
} from './manter-objeto';
import { ClasseComum } from '../tipos';
import SeletorColecoes from './SeletorColecoes.vue';
import PainelMidias from './PainelMidias.vue';
import RelacoesCentrais from './RelacoesCentrais.vue';
import { pesquisarObjetosDim } from 'src/services/api-objeto-dim';
import { textoAposUltimoChar } from '../funcoes';
import {
  carregarListaColecoes,
  classesDasUris,
  colecoesDoObjeto,
  sincronizarColecoes,
} from './colecoes-objeto';
import { useAuthStore } from 'src/stores/auth-store';
import { useDadosObjetoFisico } from 'src/stores/objeto-fisico';
import ComponenteVocabulario from './ComponenteVocabulario.vue';
import { valoresParaEnviar, validarValor } from './vocabularioSchema';
import {
  camposDosTipos,
  carregarPerfis,
  carregandoVocabulario,
  erroVocabulario,
  lerValoresVocabulario,
} from 'src/services/api-vocabulario';

import { Dialog, Notify } from 'quasar';

const useObjetoStore = useDadosObjetoFisico();
const authStore = useAuthStore();
const tipoObjeto = ref('fisico' as string);
// Coleções escolhidas na tela e as que o objeto tinha ao abrir: ao gravar,
// liga as novas e desliga as retiradas.
const colecoesSelecionadas = ref<ClasseComum[]>([]);
const colecoesOriginais = ref<string[]>([]);
const abaObjeto = ref<AbaObjeto>('basicos');
function objetoFisicoVazio(): ObjetoFisico {
  return {
    id: '',
    obj: '',
    resumo: '',
    titulo: '',
    descricao: '',
    tipoFisico: [],
    altura: 0,
    dataCriacao: '',
    dataModificacao: '',
    largura: 0,
    material: '',
    profundidade: 0,
    peso: 0,
    assunto: '',
    temRelacao: [],
    colecao: '',
    associatedMedia: [],
    tipoFisicoAbreviado: [],
    repositorio: '',
    dimensao: '',
    coordenadas: '',
    fim: '',
    inicio: '',
    lat: '',
    lon: '',
    colecaoLista: [],
    colecaoListaAbreviada: [],
    vocabulario: {},
  };
}
const objeto = ref<ObjetoFisico>(objetoFisicoVazio());

// Valores do vocabulário de um objeto já gravado só são enviados se foram
// lidos: senão, campos vazios na tela apagariam o que está gravado.
const valoresVocabularioLidos = ref(true);
const carregandoValores = ref(false);

// watch (não watchEffect): só a ABERTURA do diálogo recarrega. Com
// watchEffect, qualquer mudança no store (por exemplo, abrir por cima um
// objeto dimensional ligado) recarregava este formulário com outro objeto.
watch(
  mostrarPopUpObjetoFis,
  (aberto) => {
    if (!aberto) return;
    abaObjeto.value = abaInicialObjeto.value;
    abaInicialObjeto.value = 'basicos';
    carregarPerfis();
    carregar();
  },
  { immediate: true }
);

const repositorioDoObjeto = computed(
  () =>
    objeto.value.repositorio || authStore.get.repositorio_conectado?.uri || ''
);
const objetoUri = computed(() =>
  objeto.value.id ? objeto.value.obj || '' : ''
);
// Clicar numa etiqueta do painel abre o objeto dimensional por cima; ao
// fechá-lo, volta-se a este.
async function abrirLigado(uri: string) {
  const busca = objetoDimensionalVazio();
  busca.descricao = textoAposUltimoChar(uri, '#');
  const achado = (await pesquisarObjetosDim(busca)).find((o) => o.obj === uri);
  if (!achado) {
    Notify.create({ type: 'warning', message: 'Não encontrei esse objeto no repositório.' });
    return;
  }
  useObjetoStore.setObjetoDim(achado);
  mostrarPopUpObjetoDim.value = true;
}
function liberarEdicao() {
  somenteLeituraObjeto.value = false;
}
function cancelar() {
  if (
    objeto.value.descricao !== '' ||
    objeto.value.titulo !== '' ||
    objeto.value.resumo !== ''
  ) {
    Dialog.create({
      title: 'Confirmação',
      message:
        'Os dados não foram gravados. Tem certeza que deseja sair do formulário?',
      cancel: true,
      persistent: true,
    })
      .onOk(() => {
        mostrarPopUpObjetoFis.value = false;
      })
      .onCancel(() => {
        console.log('Usuário cancelou a saída');
      });
  } else {
    mostrarPopUpObjetoFis.value = false;
  }
}
// Cópia do objeto para enviar: só os valores do vocabulário que valem para
// os tipos marcados. null se algum valor estiver em formato inválido.
function objetoParaEnviar(): ObjetoFisico | null {
  const campos = camposVocabulario.value;
  const invalido = campos.find((c) =>
    validarValor(c.tipoDado, objeto.value.vocabulario?.[c.uri] || '')
  );
  if (invalido) {
    abaObjeto.value = 'outros';
    Notify.create({
      type: 'negative',
      message: `Confira o campo "${invalido.rotulo}" em Outros dados.`,
    });
    return null;
  }
  const copia = { ...objeto.value };
  if (valoresVocabularioLidos.value) {
    copia.vocabulario = valoresParaEnviar(objeto.value.vocabulario, campos);
  } else {
    delete copia.vocabulario;
  }
  return copia;
}
function urisSelecionadas(): string[] {
  return colecoesSelecionadas.value.map((c) => c.uri).filter((u) => !!u);
}
async function gravar() {
  if (somenteLeituraObjeto.value) {
    return;
  }
  const dados = objetoParaEnviar();
  if (!dados) return;
  // A rota de criar grava uma coleção; as demais entram como relação.
  const uris = urisSelecionadas();
  dados.colecao = uris[0] || '';
  const id = await gravarObjetoFisico(dados);
  if (!id) return;
  if (uris.length > 1) {
    await sincronizarColecoes(id, uris.slice(0, 1), uris);
  }
  // Fica aberto, agora como objeto gravado: o painel de relações e as
  // mídias passam a valer.
  const repositorio = authStore.get.repositorio_conectado?.uri || '';
  objeto.value = { ...objeto.value, id, obj: `${repositorio}#${id}`, repositorio };
  colecoesOriginais.value = uris;
  useObjetoStore.setObjeto(objeto.value);
}
async function atualizarObj() {
  if (somenteLeituraObjeto.value) {
    return;
  }
  const dados = objetoParaEnviar();
  if (!dados) return;
  if (await atualizarObjetoFisico(dados)) {
    const uris = urisSelecionadas();
    if (await sincronizarColecoes(objeto.value.id, colecoesOriginais.value, uris)) {
      colecoesOriginais.value = uris;
    }
  }
}
async function carregarColecoes(objUri: string) {
  colecoesSelecionadas.value = [];
  colecoesOriginais.value = [];
  if (!objUri) return;
  await carregarListaColecoes(authStore.get.repositorio_conectado?.uri || '');
  colecoesOriginais.value = await colecoesDoObjeto(objUri);
  colecoesSelecionadas.value = classesDasUris(colecoesOriginais.value);
}
const camposVocabulario = computed(() =>
  camposDosTipos(objeto.value.tipoFisicoAbreviado.map(uriTipoFisico))
);
async function carregarValoresVocabulario(id: string, repositorio: string) {
  valoresVocabularioLidos.value = false;
  carregandoValores.value = true;
  try {
    objeto.value.vocabulario = await lerValoresVocabulario(id, repositorio);
    valoresVocabularioLidos.value = true;
  } catch (erro) {
    Notify.create({
      type: 'warning',
      message:
        'Não foi possível ler os outros dados do objeto; eles não serão alterados ao gravar.',
    });
  } finally {
    carregandoValores.value = false;
  }
}
function carregar() {
  if (useObjetoStore.getObjeto.id) {
    objeto.value = { ...useObjetoStore.getObjeto };
    carregarColecoes(objeto.value.obj);
    objeto.value.tipoFisico = Array.isArray(objeto.value.tipoFisico)
      ? [...objeto.value.tipoFisico]
      : [];
    objeto.value.vocabulario = {};
    carregarValoresVocabulario(
      objeto.value.id,
      objeto.value.repositorio || useObjetoStore.getObjeto.repositorio
    );
  } else {
    objeto.value = objetoFisicoVazio();
    valoresVocabularioLidos.value = true;
    colecoesSelecionadas.value = [];
    colecoesOriginais.value = [];
  }
}
</script>

<template>
  <q-dialog v-model="mostrarPopUpObjetoFis" class="q-pa-md scroll" persistent>
    <q-card class="dialogo-objeto-fis">
      <q-toolbar>
        <q-toolbar-title v-if="objeto.id == ''"
          >Criar um novo objeto</q-toolbar-title
        >
        <q-toolbar-title v-else>Id. Objeto: {{ objeto.id }} </q-toolbar-title>

        <q-badge
          v-if="somenteLeituraObjeto"
          color="grey-7"
          label="Somente visualização"
          class="q-mr-md"
        />
        <q-btn icon="close" flat round dense v-close-popup />
      </q-toolbar>

      <div class="criar-objeto-container">
        <q-card class="q-pa-md" flat>
          <q-card-section>
            <q-form @submit.prevent="gravar">
              <q-tabs
                v-model="abaObjeto"
                class="text-teal"
                align="justify"
                active-color="teal"
                indicator-color="teal"
                dense
              >
                <q-tab name="basicos" label="Dados básicos" />
                <q-tab name="outros" label="Outros dados" />
                <q-tab name="midias" label="Mídias" :disable="!objeto.id">
                  <q-tooltip v-if="!objeto.id">
                    Grave o objeto para adicionar mídias
                  </q-tooltip>
                </q-tab>
              </q-tabs>
              <q-separator />
              <q-tab-panels v-model="abaObjeto" animated>
                <q-tab-panel name="basicos" class="q-gutter-y-md">
                  <q-input
                    v-model="objeto.titulo"
                    label="Título/nome do objeto"
                    required
                    outlined
                    :readonly="somenteLeituraObjeto"
                  />
                  <q-select
                    v-if="tipoObjeto == 'fisico'"
                    v-model="objeto.tipoFisicoAbreviado"
                    :options="tipos_fisicos"
                    label="Tipos de objeto"
                    multiple
                    emit-value
                    use-chips
                    map-options
                    outlined
                    :disable="somenteLeituraObjeto"
                    hint="Um ou mais. Os campos de cada tipo aparecem em Outros dados."
                  />
                  <q-input
                    v-model="objeto.resumo"
                    label="Resumo"
                    title="um texto resumido com informações importantes sobre o objeto"
                    autogrow
                    outlined
                    :readonly="somenteLeituraObjeto"
                  />
                  <q-input
                    v-model="objeto.descricao"
                    label="Descrição"
                    title="uma descrição detalhada do objeto digital"
                    autogrow
                    outlined
                    :readonly="somenteLeituraObjeto"
                  />
                  <SeletorColecoes
                    v-model="colecoesSelecionadas"
                    :somente-leitura="somenteLeituraObjeto"
                  />
                  <RelacoesCentrais
                    :objeto-uri="objetoUri"
                    :somente-leitura="somenteLeituraObjeto"
                    @abrir="abrirLigado"
                  />
                </q-tab-panel>
                <q-tab-panel name="outros">
                  <ComponenteVocabulario
                    v-model="objeto.vocabulario"
                    :campos="camposVocabulario"
                    :tipos="objeto.tipoFisicoAbreviado"
                    :somente-leitura="somenteLeituraObjeto"
                    :carregando="carregandoVocabulario || carregandoValores"
                    :erro="erroVocabulario"
                  />
                </q-tab-panel>
                <q-tab-panel name="midias">
                  <PainelMidias
                    v-if="objeto.id"
                    :objeto-id="objeto.id"
                    :repositorio="repositorioDoObjeto"
                    :somente-leitura="somenteLeituraObjeto"
                  />
                </q-tab-panel>
              </q-tab-panels>
            </q-form>
          </q-card-section>
        </q-card>
      </div>

      <q-card-actions class="botoes-fixos">
        <q-btn-group flat push>
          <q-btn
            @click="gravar"
            label="Gravar Novo Objeto"
            color="primary"
            v-if="objeto.id == '' && !somenteLeituraObjeto"
          />
          <q-btn
            @click="cancelar()"
            label="Cancelar"
            color="secondary"
            v-if="objeto.id == '' && !somenteLeituraObjeto"
          />
          <q-btn
            @click="atualizarObj"
            label="Atualizar Objeto"
            color="green-8"
            v-if="objeto.id != '' && !somenteLeituraObjeto"
          />
          <q-btn
            @click="liberarEdicao"
            label="Editar"
            color="primary"
            v-if="
              objeto.id != '' && somenteLeituraObjeto && usuarioAdminLogado
            "
          />
          <q-btn
            @click="mostrarPopUpObjetoFis = false"
            label="Voltar"
            color="secondary"
            v-if="objeto.id != ''"
          />
        </q-btn-group>
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.dialogo-objeto-fis {
  width: 80vw;
  max-width: 90vw;
  height: 85vh;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
}
.criar-objeto-container {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}
.botoes-fixos {
  flex: 0 0 auto;
  border-top: 1px solid #e0e0e0;
  background: #fff;
}
</style>
