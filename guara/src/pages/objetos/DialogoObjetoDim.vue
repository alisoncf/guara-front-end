<script setup lang="ts">
import { computed, ref, onBeforeMount, watch } from 'vue';

import {
  ListaTipoDim,
  Dimensao,
  ObjetoDimensional,
  objetoDimensionalVazio,
  DimMapping,
  mostrarPopUpObjetoDim,
  mostrarPopUpRelacoes,
  PERTENCE_COLECAO,
  somenteLeituraObjeto,
  Tripla,
  usuarioAdminLogado,
} from './manter-objeto';
import {
  addRelacao,
  gravarObjetoDim,
  id_novo_objeto_dim_gravado,
  pesquisarObjetosDim,
  pesquisarRelacoes,
  removerRelacao,
} from 'src/services/api-objeto-dim';
import { useDadosObjetoFisico } from 'src/stores/objeto-fisico';
import { FuncaoComCallback, textoAposUltimoChar } from '../funcoes';
import {
  listarClasses,
  PesquisarSugestaoCidade,
  PesquisarSugestaoEvento,
} from 'src/services/api';
import { ClasseComum } from '../tipos';
import ComponenteVocabulario from './ComponenteVocabulario.vue';
import RelacoesCentrais from './RelacoesCentrais.vue';
import { useAuthStore } from 'src/stores/auth-store';
import {
  DICA_DATA,
  valoresParaEnviar,
  validarValor,
} from './vocabularioSchema';
import {
  camposDosTipos,
  carregarPerfis,
  carregandoVocabulario,
  erroVocabulario,
  lerValoresVocabulario,
} from 'src/services/api-vocabulario';
import { Notify } from 'quasar';
const useObjetoStore = useDadosObjetoFisico();
const authStore = useAuthStore();
const listaDim = ListaTipoDim();
const tipoSelecionado = ref(DimMapping('pessoa') as Dimensao);
const abaObjeto = ref<'basicos' | 'outros'>('basicos');
const objeto = ref<ObjetoDimensional>(objetoDimensionalVazio());

// Objeto dimensional só tem um tipo por vez (diferente do físico, que
// aceita vários).
const tiposVocabulario = computed(() =>
  tipoSelecionado.value?.uri ? [tipoSelecionado.value.uri] : []
);
const camposVocabulario = computed(() =>
  camposDosTipos(tiposVocabulario.value)
);
const dimensaoAtual = computed(() =>
  (tipoSelecionado.value?.tipo || '').toLowerCase()
);

// Valores do vocabulário de um objeto já gravado só são enviados se foram
// lidos: senão, campos vazios na tela apagariam o que está gravado.
const valoresVocabularioLidos = ref(true);
const carregandoValores = ref(false);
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

// URI completa do objeto (vazia enquanto não foi salvo): as relações
// centrais só podem ser ligadas depois de salvar.
const objetoUri = computed(() => {
  if (!objeto.value.id) return '';
  return objeto.value.obj || `${authStore.get.repositorio_conectado?.uri}#${objeto.value.id}`;
});

// ---- Aviso de objeto repetido -----------------------------------------
// Ao criar, compara o título com os objetos da mesma dimensão (carregados
// uma vez por dimensão). Parecido = um título contém o outro, ou a maioria
// das palavras é igual.
const existentesDaDimensao = ref<ObjetoDimensional[]>([]);
const dimensaoCarregada = ref('');
async function carregarExistentes() {
  const tipo = tipoSelecionado.value?.tipo || '';
  if (!tipo || dimensaoCarregada.value === tipo) return;
  dimensaoCarregada.value = tipo;
  const busca = objetoDimensionalVazio();
  busca.tipo = tipoSelecionado.value;
  existentesDaDimensao.value = await pesquisarObjetosDim(busca);
}
const PALAVRAS_VAZIAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'go']);
function palavras(texto: string): string[] {
  return (texto || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !PALAVRAS_VAZIAS.has(p));
}
const parecidos = computed(() => {
  if (objeto.value.id || somenteLeituraObjeto.value) return [];
  const alvo = palavras(objeto.value.titulo);
  if (alvo.join(' ').length < 4) return [];
  const textoAlvo = alvo.join(' ');
  return existentesDaDimensao.value
    .filter((o) => {
      const outro = palavras(o.titulo);
      const textoOutro = outro.join(' ');
      if (!textoOutro) return false;
      if (textoOutro.includes(textoAlvo) || textoAlvo.includes(textoOutro)) return true;
      const comuns = alvo.filter((p) => outro.includes(p)).length;
      return comuns / Math.max(alvo.length, outro.length) >= 0.6;
    })
    .slice(0, 3);
});

// Painel de relações centrais: recarrega quando "Todas as relações"
// (o diálogo completo) é fechado, para mostrar o que foi mudado lá.
const painelRelacoes = ref<InstanceType<typeof RelacoesCentrais> | null>(null);
watch(mostrarPopUpRelacoes, (aberto) => {
  if (!aberto && mostrarPopUpObjetoDim.value) painelRelacoes.value?.carregar();
});

// ---- Navegar pelas relações (abrir o objeto ligado) ---------------------
const historico = ref<ObjetoDimensional[]>([]);
async function abrirLigado(uri: string) {
  const busca = objetoDimensionalVazio();
  busca.descricao = textoAposUltimoChar(uri, '#');
  const achado = (await pesquisarObjetosDim(busca)).find((o) => o.obj === uri);
  if (!achado) {
    Notify.create({ type: 'warning', message: 'Não encontrei esse objeto no repositório.' });
    return;
  }
  historico.value.push({ ...objeto.value, tipo: tipoSelecionado.value });
  abrirObjeto(achado);
}
function voltarNoHistorico() {
  const anterior = historico.value.pop();
  if (anterior) abrirObjeto(anterior);
}
function abrirObjeto(alvo: ObjetoDimensional) {
  useObjetoStore.setObjetoDim(alvo);
  useObjetoStore.setObjeto(alvo);
  abaObjeto.value = 'basicos';
  carregar();
}

// ---- Dados básicos por dimensão -------------------------------------
const PERIODICIDADES = [
  'Única', 'Semanal', 'Mensal', 'Semestral', 'Anual', 'Bienal', 'Irregular',
];
// Campos de cada dimensão (os demais vão vazios ao gravar: o back-end
// recusa valor num campo de outra dimensão).
const CAMPOS_POR_DIMENSAO: Record<string, string[]> = {
  pessoa: ['dataNascimento', 'dataMorte', 'apelido', 'localNascimento', 'localMorte'],
  lugar: ['coordenadas'],
  tempo: ['inicio', 'fim'],
  evento: ['inicio', 'fim', 'periodicidade'],
};
const TODOS_CAMPOS_BASICOS = [
  'dataNascimento', 'dataMorte', 'apelido', 'localNascimento', 'localMorte',
  'coordenadas', 'inicio', 'fim', 'periodicidade',
];
const CAMPOS_DATA: Record<string, string> = {
  dataNascimento: 'Data de nascimento',
  dataMorte: 'Data de morte',
  inicio: 'Início',
  fim: 'Fim',
};
const RE_COORDENADAS = /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/;
function validarCoordenadas(v: string): string {
  const texto = (v || '').trim();
  if (!texto) return '';
  if (!RE_COORDENADAS.test(texto)) {
    return 'Use latitude, longitude com ponto decimal (ex.: -16.68, -49.25)';
  }
  const [lat, lon] = texto.split(',').map((x) => Number(x));
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return 'Latitude entre -90 e 90, longitude entre -180 e 180';
  }
  return '';
}
const regraData = [(v: string) => validarValor('data', v) || true];
const regraCoordenadas = [(v: string) => validarCoordenadas(v) || true];

// Locais de nascimento e morte: busca entre os Lugares do repositório.
interface OpcaoLugar {
  label: string;
  value: string;
}
const opcoesLugar = ref<OpcaoLugar[]>([]);
function opcoesIniciaisLugar(): OpcaoLugar[] {
  const opcoes: OpcaoLugar[] = [];
  if (objeto.value.localNascimento) {
    opcoes.push({
      label: objeto.value.localNascimentoTitulo || objeto.value.localNascimento,
      value: objeto.value.localNascimento,
    });
  }
  if (objeto.value.localMorte && objeto.value.localMorte !== objeto.value.localNascimento) {
    opcoes.push({
      label: objeto.value.localMorteTitulo || objeto.value.localMorte,
      value: objeto.value.localMorte,
    });
  }
  return opcoes;
}
async function filtrarLugares(valor: string, atualizar: FuncaoComCallback) {
  const busca = objetoDimensionalVazio();
  busca.descricao = valor;
  busca.tipo = DimMapping('lugar');
  const lugares = await pesquisarObjetosDim(busca);
  atualizar(() => {
    opcoesLugar.value = lugares.map((l) => ({ label: l.titulo, value: l.obj }));
  });
}
function rotuloLugar(uri?: string): string {
  if (!uri) return '';
  return (
    opcoesLugar.value.find((o) => o.value === uri)?.label ||
    (uri === objeto.value.localNascimento ? objeto.value.localNascimentoTitulo : '') ||
    (uri === objeto.value.localMorte ? objeto.value.localMorteTitulo : '') ||
    textoAposUltimoChar(uri, '#')
  );
}

// Cópia do objeto para enviar ao back-end, ou null se algum campo estiver
// em formato inválido (já avisa o usuário).
function objetoParaEnviar(): ObjetoDimensional | null {
  const dados: ObjetoDimensional = { ...objeto.value, tipo: tipoSelecionado.value };
  const camposDaDimensao = CAMPOS_POR_DIMENSAO[dimensaoAtual.value] || [];
  const registro = dados as unknown as Record<string, unknown>;
  delete registro.lugarMaior; // só leitura: editado em Relações
  for (const campo of TODOS_CAMPOS_BASICOS) {
    if (!camposDaDimensao.includes(campo)) {
      registro[campo] = '';
    } else if (registro[campo] == null) {
      registro[campo] = '';
    }
  }
  for (const [campo, rotulo] of Object.entries(CAMPOS_DATA)) {
    if (camposDaDimensao.includes(campo) && validarValor('data', String(registro[campo] || ''))) {
      abaObjeto.value = 'basicos';
      Notify.create({ type: 'negative', message: `Confira o campo "${rotulo}".` });
      return null;
    }
  }
  if (camposDaDimensao.includes('coordenadas') && validarCoordenadas(dados.coordenadas)) {
    abaObjeto.value = 'basicos';
    Notify.create({ type: 'negative', message: 'Confira as coordenadas.' });
    return null;
  }
  const invalido = camposVocabulario.value.find((c) =>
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
  if (valoresVocabularioLidos.value) {
    dados.vocabulario = valoresParaEnviar(objeto.value.vocabulario, camposVocabulario.value);
  } else {
    delete dados.vocabulario;
  }
  return dados;
}

// Coleção (classe da estrutura do acervo) à qual o objeto vai ser
// relacionado ao salvar - evita ter que abrir "Adicionar Relação" à parte.
// colecoesOriginaisUris guarda a(s) relação(ões) :colecao que o objeto já
// tinha ao abrir o diálogo, pra poder REMOVER na hora de salvar em vez de
// só empilhar mais uma (senão, editando várias vezes, o objeto acumula
// várias relações :colecao e fica confuso qual vale).
const listaColecoes = ref<ClasseComum[]>([]);
const colecoesFiltradas = ref<ClasseComum[]>([]);
const colecoesSelecionadas = ref<ClasseComum[]>([]);
const colecoesOriginaisUris = ref<string[]>([]);

function rotuloColecao(colecao: ClasseComum): string {
  return colecao?.label || colecao?.nome_curto || '';
}
async function carregarColecoes() {
  listaColecoes.value = await listarClasses('', true);
  colecoesFiltradas.value = listaColecoes.value;
}
function removerColecaoSelecionada(colecao: ClasseComum) {
  colecoesSelecionadas.value = colecoesSelecionadas.value.filter(
    (c) => c.uri !== colecao.uri
  );
}
function filtrarColecoes(valor: string, atualizar: FuncaoComCallback) {
  atualizar(() => {
    if (valor === '') {
      colecoesFiltradas.value = listaColecoes.value;
      return;
    }
    const busca = valor.toLocaleLowerCase();
    colecoesFiltradas.value = listaColecoes.value.filter((colecao) =>
      rotuloColecao(colecao).toLocaleLowerCase().includes(busca)
    );
  });
}
async function carregarColecaoAtual(objUri: string) {
  colecoesOriginaisUris.value = [];
  colecoesSelecionadas.value = [];
  if (!objUri) {
    return;
  }
  const relacoes = await pesquisarRelacoes(objUri);
  const relacoesColecao = relacoes.filter(
    (r: any) => r.propriedade_abreviada === PERTENCE_COLECAO.nome
  );
  colecoesOriginaisUris.value = relacoesColecao
    .map((r: any) => r.valor?.value)
    .filter((uri: string | undefined): uri is string => !!uri);

  if (colecoesOriginaisUris.value.length > 0) {
    if (listaColecoes.value.length === 0) {
      await carregarColecoes();
    }
    colecoesSelecionadas.value = colecoesOriginaisUris.value
      .map((uri) => listaColecoes.value.find((c) => c.uri === uri))
      .filter((c): c is ClasseComum => !!c);
  }
}

// watch (não watchEffect): só a ABERTURA do diálogo recarrega. Com
// watchEffect, gravar (que atualiza o store) recarregava tudo de novo.
watch(
  mostrarPopUpObjetoDim,
  (aberto) => {
    if (!aberto) return;
    historico.value = [];
    abaObjeto.value = 'basicos';
    carregarPerfis();
    carregar();
    if (listaColecoes.value.length === 0) {
      carregarColecoes();
    }
  },
  { immediate: true }
);
function carregar() {
  const idNoStore = useObjetoStore.getObjetoDim.id || '';
  colecoesSelecionadas.value = [];
  colecoesOriginaisUris.value = [];
  if (idNoStore && objeto.value.id === idNoStore) {
    return;
  }
  if (idNoStore) {
    objeto.value = { ...useObjetoStore.getObjetoDim };
    tipoSelecionado.value = DimMapping(
      textoAposUltimoChar(objeto.value.tipo, '#')
    );
    objeto.value.vocabulario = {};
    opcoesLugar.value = opcoesIniciaisLugar();
    carregarValoresVocabulario(
      objeto.value.id,
      objeto.value.repositorio || useObjetoStore.getObjetoDim.repositorio
    );
    carregarColecaoAtual(objeto.value.obj);
  } else {
    // Objeto novo: o tipo vem do contexto (filtro da lista, tipo de
    // relação), se quem abriu informou; senão, Pessoa.
    const tipoInicial = useObjetoStore.getObjetoDim.tipo?.tipo || '';
    objeto.value = objetoDimensionalVazio();
    tipoSelecionado.value = DimMapping(tipoInicial || 'pessoa');
    valoresVocabularioLidos.value = true;
    opcoesLugar.value = [];
    carregarExistentes();
  }
}

function liberarEdicao() {
  somenteLeituraObjeto.value = false;
}
async function gravar(): Promise<boolean> {
  if (somenteLeituraObjeto.value) {
    return false;
  }
  const dados = objetoParaEnviar();
  if (!dados) {
    return false;
  }
  objeto.value.tipo = tipoSelecionado.value;
  const eraNovo = objeto.value.id == '';

  try {
    await gravarObjetoDim(dados);
  } catch (error) {
    // gravarObjetoDim já mostrou o Notify de erro — só interrompe aqui
    // para não seguir como se a gravação tivesse dado certo
    return false;
  }

  if (eraNovo) {
    objeto.value.id = id_novo_objeto_dim_gravado.value;
    objeto.value.obj = `${authStore.get.repositorio_conectado?.uri}#${objeto.value.id}`;
    useObjetoStore.setObjetoDim(objeto.value);
    existentesDaDimensao.value.push({ ...objeto.value });
  }

  const novasUris = colecoesSelecionadas.value
    .map((c) => c.uri)
    .filter((uri): uri is string => !!uri);
  const urisParaRemover = colecoesOriginaisUris.value.filter(
    (uri) => !novasUris.includes(uri)
  );
  const urisParaAdicionar = novasUris.filter(
    (uri) => !colecoesOriginaisUris.value.includes(uri)
  );

  function triplaColecao(uri: string): Tripla {
    return {
      prefixo: '',
      id: objeto.value.id,
      propriedade: PERTENCE_COLECAO.uri,
      valor: uri,
      complemento: '',
      tipo_recurso: 'uri',
      titulo: '',
      propriedade_abreviada: PERTENCE_COLECAO.nome,
    };
  }
  for (const uri of urisParaRemover) {
    await removerRelacao(triplaColecao(uri));
  }
  for (const uri of urisParaAdicionar) {
    addRelacao(triplaColecao(uri));
  }
  colecoesOriginaisUris.value = novasUris;
  return true;
}

// Para digitar vários em sequência: salva e abre um novo do mesmo tipo,
// com as mesmas coleções.
async function gravarECadastrarOutro() {
  if (!(await gravar())) return;
  const colecoes = [...colecoesSelecionadas.value];
  objeto.value = { ...objetoDimensionalVazio(), tipo: tipoSelecionado.value };
  useObjetoStore.setObjetoDim(objeto.value);
  colecoesOriginaisUris.value = [];
  colecoesSelecionadas.value = colecoes;
  valoresVocabularioLidos.value = true;
  opcoesLugar.value = [];
  historico.value = [];
  abaObjeto.value = 'basicos';
}
function irParaMapa() {
  const coordenadas = objeto.value.coordenadas; // Ex: "-16.6809,-49.2534"
  if (coordenadas) {
    const url = `https://www.google.com/maps?q=${encodeURIComponent(
      coordenadas
    )}`;
    window.open(url, '_blank');
  } else {
    console.warn('Coordenadas não encontradas');
  }
}

// Os dois dependem de um backend com IA, que às vezes demora ou falha -
// esses indicadores dão feedback visual de que a busca está em andamento.
const buscandoSugestaoCidade = ref(false);
const buscandoSugestaoEvento = ref(false);
const dicaBuscaIA = computed(() => {
  if (buscandoSugestaoCidade.value) {
    return 'Buscando sugestão de cidade com IA... isso pode levar alguns segundos.';
  }
  if (buscandoSugestaoEvento.value) {
    return 'Buscando sugestão de evento com IA... isso pode levar alguns segundos.';
  }
  return '';
});

async function irParaSugestaoCidade() {
  if (buscandoSugestaoCidade.value) {
    return;
  }
  buscandoSugestaoCidade.value = true;
  try {
    const resultado = await PesquisarSugestaoCidade(objeto.value.titulo);
    if (resultado && resultado.length > 0) {
      const sugestao = resultado[0];
      objeto.value.coordenadas = `${sugestao.latitude},${sugestao.longitude}`;
      objeto.value.descricao = sugestao.lugar + ' - ' + sugestao.titulo;
      objeto.value.resumo = sugestao.descricao;
    } else {
      console.warn('Nenhuma sugestão de cidade encontrada');
    }
  } finally {
    buscandoSugestaoCidade.value = false;
  }
}
async function irParaSugestaoEvento() {
  if (buscandoSugestaoEvento.value) {
    return;
  }
  buscandoSugestaoEvento.value = true;
  try {
    const resultado = await PesquisarSugestaoEvento(objeto.value.titulo);
    if (resultado && resultado.length > 0) {
      const sugestao = resultado[0];
      objeto.value.descricao =
        sugestao.descricao_historico +
        sugestao.atividades_principais +
        sugestao.lugar +
        sugestao.titulo;
      objeto.value.resumo = sugestao.descricao_historico;
    } else {
      console.warn('Nenhuma sugestão de evento encontrada');
    }
  } finally {
    buscandoSugestaoEvento.value = false;
  }
}
function irParaRelacoes() {
  if (somenteLeituraObjeto.value) {
    return;
  }
  useObjetoStore.setObjeto(objeto.value);
  mostrarPopUpRelacoes.value = true;
}
function novo() {
  if (somenteLeituraObjeto.value) {
    return;
  }
  objeto.value = { ...objetoDimensionalVazio(), tipo: tipoSelecionado.value };
  valoresVocabularioLidos.value = true;
  opcoesLugar.value = [];
}
// Trocou o tipo de um objeto novo: o aviso de repetido compara com a
// nova dimensão.
watch(tipoSelecionado, () => {
  if (!objeto.value.id) carregarExistentes();
});
onBeforeMount(() => {
  console.log('montando');
});
</script>

<template>
  <q-dialog v-model="mostrarPopUpObjetoDim" class="q-pa-md scroll" persistent>
    <q-card class="dialogo-objeto-dim">
      <q-toolbar>
        <q-btn
          v-if="historico.length"
          icon="arrow_back"
          flat
          round
          dense
          @click="voltarNoHistorico"
        >
          <q-tooltip>Voltar para {{ historico[historico.length - 1].titulo }}</q-tooltip>
        </q-btn>
        <q-toolbar-title v-if="!objeto.id || objeto.id == ''"
          >Criar {{ tipoSelecionado.tipo }}
        </q-toolbar-title>
        <q-toolbar-title v-else
          >{{ tipoSelecionado.tipo }} - {{ objeto.titulo }}
        </q-toolbar-title>
        <q-badge
          v-if="somenteLeituraObjeto"
          color="grey-7"
          label="Somente visualização"
          class="q-mr-md"
        />
        <q-btn icon="close" flat round dense v-close-popup />
      </q-toolbar>

      <div class="dialogo-objeto-dim-corpo">
        <q-card-section class="dialogo-objeto-dim-conteudo">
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
          </q-tabs>
          <q-separator />
          <q-tab-panels v-model="abaObjeto" animated>
            <q-tab-panel name="basicos">
              <div class="q-gutter-x-md">
                <label>Dimensão/Tipo</label>
                <q-select
                  v-model="tipoSelecionado"
                  outlined
                  :options="listaDim"
                  option-label="tipo"
                  label="tipo"
                  fill-input
                  clearable
                  :disable="somenteLeituraObjeto"
                ></q-select>
              </div>

              <q-input
                v-model="objeto.titulo"
                outlined
                label="Título/nome do objeto"
                :readonly="somenteLeituraObjeto"
                :hint="dicaBuscaIA"
              >
                <q-btn
                  v-if="tipoSelecionado.tipo.toLowerCase() == 'lugar'"
                  icon="smart_toy"
                  :loading="buscandoSugestaoCidade"
                  :disable="buscandoSugestaoCidade"
                  @click="irParaSugestaoCidade"
                  flat
                  size="smaller"
                >
                  <q-tooltip>Sugerir dados da cidade com IA</q-tooltip>
                  <template v-slot:loading>
                    <q-spinner-dots />
                  </template>
                </q-btn>
                <q-btn
                  v-if="tipoSelecionado.tipo.toLowerCase() == 'evento'"
                  icon="smart_toy"
                  :loading="buscandoSugestaoEvento"
                  :disable="buscandoSugestaoEvento"
                  @click="irParaSugestaoEvento"
                  flat
                  size="smaller"
                >
                  <q-tooltip>Sugerir dados do evento com IA</q-tooltip>
                  <template v-slot:loading>
                    <q-spinner-dots />
                  </template>
                </q-btn>
              </q-input>
              <q-banner
                v-if="parecidos.length"
                dense
                rounded
                class="bg-orange-1 text-orange-10 q-mb-sm"
              >
                <template #avatar><q-icon name="warning_amber" color="orange-8" /></template>
                Já existe{{ parecidos.length > 1 ? 'm' : '' }} no acervo:
                <span v-for="(p, i) in parecidos" :key="p.obj">
                  <a href="#" class="text-weight-bold" @click.prevent="abrirLigado(p.obj)">{{ p.titulo }}</a
                  >{{ i < parecidos.length - 1 ? ', ' : '' }}
                </span>
                . Abra para completar, em vez de cadastrar de novo.
              </q-banner>
              <q-input
                v-model="objeto.resumo"
                label="Resumo"
                outlined
                title="uma versão resumida para o usuário ter uma visão geral"
                autogrow
                :readonly="somenteLeituraObjeto"
              />
              <q-input
                v-model="objeto.descricao"
                label="Descrição"
                autogrow
                outlined
                title="Uma descrição pormenorizada do evento com local,
          marcos históricos, fatos e figuras importantes etc"
                :readonly="somenteLeituraObjeto"
              />
              <q-input
                v-if="dimensaoAtual == 'lugar'"
                v-model="objeto.coordenadas"
                label="Coordenadas (latitude, longitude)"
                hint="Ex.: -16.68, -49.25"
                :rules="regraCoordenadas"
                lazy-rules
                outlined
                :readonly="somenteLeituraObjeto"
              >
                <template v-slot:append>
                  <q-btn
                    icon="pin_drop"
                    @click="irParaMapa"
                    flat
                    size="smaller"
                  />
                </template>
              </q-input>

              <template v-if="dimensaoAtual == 'pessoa'">
                <q-input
                  v-model="objeto.apelido"
                  label="Apelido"
                  outlined
                  :readonly="somenteLeituraObjeto"
                />
                <div class="row q-col-gutter-md">
                  <q-input
                    class="col-12 col-sm-6"
                    v-model="objeto.dataNascimento"
                    label="Data de nascimento"
                    :hint="DICA_DATA"
                    :rules="regraData"
                    lazy-rules
                    outlined
                    :readonly="somenteLeituraObjeto"
                  />
                  <q-input
                    class="col-12 col-sm-6"
                    v-model="objeto.dataMorte"
                    label="Data de morte"
                    :hint="DICA_DATA"
                    :rules="regraData"
                    lazy-rules
                    outlined
                    :readonly="somenteLeituraObjeto"
                  />
                </div>
                <div class="row q-col-gutter-md">
                  <q-select
                    class="col-12 col-sm-6"
                    v-model="objeto.localNascimento"
                    :options="opcoesLugar"
                    :display-value="rotuloLugar(objeto.localNascimento)"
                    label="Local de nascimento"
                    hint="Digite para buscar entre os Lugares cadastrados"
                    use-input
                    input-debounce="300"
                    emit-value
                    map-options
                    clearable
                    outlined
                    :disable="somenteLeituraObjeto"
                    @filter="filtrarLugares"
                  >
                    <template v-slot:no-option>
                      <q-item>
                        <q-item-section class="text-grey">
                          Nenhum Lugar encontrado
                        </q-item-section>
                      </q-item>
                    </template>
                  </q-select>
                  <q-select
                    class="col-12 col-sm-6"
                    v-model="objeto.localMorte"
                    :options="opcoesLugar"
                    :display-value="rotuloLugar(objeto.localMorte)"
                    label="Local de morte"
                    hint="Digite para buscar entre os Lugares cadastrados"
                    use-input
                    input-debounce="300"
                    emit-value
                    map-options
                    clearable
                    outlined
                    :disable="somenteLeituraObjeto"
                    @filter="filtrarLugares"
                  >
                    <template v-slot:no-option>
                      <q-item>
                        <q-item-section class="text-grey">
                          Nenhum Lugar encontrado
                        </q-item-section>
                      </q-item>
                    </template>
                  </q-select>
                </div>
              </template>

              <div
                v-if="dimensaoAtual == 'tempo' || dimensaoAtual == 'evento'"
                class="row q-col-gutter-md"
              >
                <q-input
                  class="col-12 col-sm-6"
                  v-model="objeto.inicio"
                  label="Início"
                  :hint="DICA_DATA"
                  :rules="regraData"
                  lazy-rules
                  outlined
                  :readonly="somenteLeituraObjeto"
                />
                <q-input
                  class="col-12 col-sm-6"
                  v-model="objeto.fim"
                  label="Fim"
                  :hint="DICA_DATA"
                  :rules="regraData"
                  lazy-rules
                  outlined
                  :readonly="somenteLeituraObjeto"
                />
              </div>
              <q-select
                v-if="dimensaoAtual == 'evento'"
                v-model="objeto.periodicidade"
                :options="PERIODICIDADES"
                label="Periodicidade"
                clearable
                outlined
                :disable="somenteLeituraObjeto"
              />
              <q-select
                v-model="colecoesSelecionadas"
                :options="colecoesFiltradas"
                :option-label="rotuloColecao"
                label="Coleções (opcional)"
                hint="Ao salvar, relaciona o objeto a essas coleções automaticamente"
                outlined
                multiple
                use-input
                input-debounce="300"
                hide-selected
                clearable
                :disable="somenteLeituraObjeto"
                @filter="filtrarColecoes"
              >
                <template v-slot:option="scope">
                  <q-item v-bind="scope.itemProps">
                    <q-item-section>
                      <q-item-label>{{
                        scope.opt.label || scope.opt.nome_curto
                      }}</q-item-label>
                      <q-item-label
                        caption
                        v-if="scope.opt.mae_curta && scope.opt.mae_curta != '-'"
                      >
                        Classe mãe: {{ scope.opt.mae_curta }}
                      </q-item-label>
                    </q-item-section>
                  </q-item>
                </template>
              </q-select>

              <div
                v-if="colecoesSelecionadas.length > 0"
                class="colecoes-selecionadas-chips"
              >
                <q-chip
                  v-for="colecao in colecoesSelecionadas"
                  :key="colecao.uri"
                  removable
                  :disable="somenteLeituraObjeto"
                  color="primary"
                  text-color="white"
                  icon="folder_special"
                  @remove="removerColecaoSelecionada(colecao)"
                >
                  {{ rotuloColecao(colecao) }}
                </q-chip>
              </div>

              <RelacoesCentrais
                ref="painelRelacoes"
                :objeto-uri="objetoUri"
                :somente-leitura="somenteLeituraObjeto"
                :dimensao-objeto="tipoSelecionado.tipo"
                @abrir="abrirLigado"
              />
            </q-tab-panel>
            <q-tab-panel name="outros">
              <ComponenteVocabulario
                v-model="objeto.vocabulario"
                :campos="camposVocabulario"
                :tipos="tiposVocabulario"
                :somente-leitura="somenteLeituraObjeto"
                :carregando="carregandoVocabulario || carregandoValores"
                :erro="erroVocabulario"
              />
            </q-tab-panel>
          </q-tab-panels>
        </q-card-section>

      </div>

      <q-card-actions class="botoes-fixos">
        <q-btn-group flat push>
          <q-btn
            @click="gravar"
            label="Salvar"
            color="primary"
            v-if="!somenteLeituraObjeto"
          />
          <q-btn
            @click="gravarECadastrarOutro"
            :label="'Salvar e cadastrar outro ' + (tipoSelecionado.tipo || '').toLowerCase()"
            color="primary"
            outline
            v-if="!somenteLeituraObjeto"
          />

          <q-btn
            @click="irParaRelacoes"
            label="Todas as relações"
            color="purple-3"
            v-if="objeto.id && objeto.id != '' && !somenteLeituraObjeto"
          />
          <q-btn
            @click="liberarEdicao"
            label="Editar"
            color="orange-8"
            v-if="
              objeto.id &&
              objeto.id != '' &&
              somenteLeituraObjeto &&
              usuarioAdminLogado
            "
          />

          <q-btn
            label="Voltar"
            @click="mostrarPopUpObjetoDim = false"
            color="secondary"
            outlined
          />
        </q-btn-group>
        <q-btn @click="novo" rounded icon="add" v-if="!somenteLeituraObjeto" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<style scoped>
.colecoes-selecionadas-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: -8px;
  margin-bottom: 8px;
}
.dialogo-objeto-dim {
  width: 90vw;
  max-width: 90vw;
  height: 85vh;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
}
.dialogo-objeto-dim-corpo {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: row;
}
.dialogo-objeto-dim-conteudo {
  flex: 1 1 auto;
  min-width: 0;
  overflow-y: auto;
}
.botoes-fixos {
  flex: 0 0 auto;
  border-top: 1px solid #e0e0e0;
  background: #fff;
}
</style>
