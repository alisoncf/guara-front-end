import apiConfig from 'src/apiConfig';
import { computed, ref } from 'vue';
import { useAuthStore } from 'src/stores/auth-store';

const authStore = useAuthStore();

export const mostrarPopUpObjetoDim = ref(false);
export const mostrarPopUpObjetoFis = ref(false);
// Aba em que a próxima janela de objeto abre (o atalho "Mídias" das listas
// abre direto na aba Mídias). A janela volta para 'basicos' ao usar.
export type AbaObjeto = 'basicos' | 'outros' | 'midias';
export const abaInicialObjeto = ref<AbaObjeto>('basicos');
export const mostrarPopUpRelacoes = ref(false);
export const mostrarPopUpAddRelacao = ref(false);
export const mostrarPopUpGrafoRelacoes = ref(false);

// Quando definido, o diálogo de "Adicionar Relação" abre já com este tipo selecionado
export const relacaoPreSelecionada = ref<Relacao | null>(null);

// Quando definido, o diálogo "Gerenciar Relações" abre já filtrado por esta dimensão
export const dimensaoFiltroInicialRelacoes = ref<Dimensao | null>(null);

// Controla se os diálogos de objeto abrem apenas para visualização (sem permitir alterações)
export const somenteLeituraObjeto = ref(false);

// Somente usuários administradores autenticados podem criar/editar objetos
export const usuarioAdminLogado = computed(
  () => authStore.get.isLoggedIn === true && !!authStore.get.user
);
export interface Dimensao {
  tipo: string;
  uri: string;
}
export interface ObjetoFisico {
  obj: string; // URI completa do objeto
  id: string; // ID do objeto (final da URI)
  titulo: string;
  tipoFisico: string[];
  tipoFisicoAbreviado: string[];
  resumo: string;
  descricao: string;
  assunto: string;
  temRelacao: string[];
  altura: number;
  largura: number;
  profundidade: number;
  peso: number;
  material: string;
  dataCriacao: string; // Data de criação do objeto
  dataModificacao: string; // Data de modificação do objeto
  colecao: string; // classe/coleção atribuída na criação (usada pelo seletor em árvore)
  colecaoLista: string[]; // todas as coleções associadas (URIs), para exibição em listas/tabelas
  colecaoListaAbreviada: string[];
  associatedMedia: string[];
  repositorio: string;
  dimensao: string;
  coordenadas: string;
  lat: string;
  lon: string;
  inicio: string;
  fim: string;
  // "Outros dados": valores do vocabulário, { uri da propriedade: valor }.
  // Os campos vêm dos perfis da API (ver services/api-vocabulario.ts).
  vocabulario?: Record<string, string>;
}
export function DimMapping(tipo: string): Dimensao {
  switch (tipo.toLocaleLowerCase()) {
    case 'pessoa':
      return tipoDimensional.Pessoa();
      break;
    case 'evento':
      return tipoDimensional.Evento();
      break;
    case 'tempo':
      return tipoDimensional.Tempo();
      break;
    case 'lugar':
      return tipoDimensional.Lugar();
      break;

    default:
      return { tipo: '', uri: '' };
      break;
  }
}
export const tipoDimensional = {
  Pessoa(): Dimensao {
    return { tipo: 'Pessoa', uri: apiConfig.dimension.Pessoa };
  },
  Lugar() {
    return { tipo: 'Lugar', uri: apiConfig.dimension.Lugar };
  },
  Tempo() {
    return { tipo: 'Tempo', uri: apiConfig.dimension.Tempo };
  },
  Evento() {
    return { tipo: 'Evento', uri: apiConfig.dimension.Evento };
  },
};
export interface ObjetoDigital {
  obj: string; // URI completa do objeto
  id: string; // ID do objeto (final da URI)
  titulo: string;
  resumo: string;
  descricao: string;
  assunto: string;
  tipo: string;
  tipoFisico: string;
  keyword: string;
  coordenadas: string;
  lat: string;
  lon: string;
  inicio: string;
  fim: string;
}

export interface ObjetoDimensional {
  obj: string; // URI completa do objeto
  id: string; // ID do objeto (final da URI)
  tipo: Dimensao;
  titulo: string;
  resumo: string;
  descricao: string;
  assunto: string;
  temRelacao: string[];
  quem: string[];
  quando: string[];
  onde: string[];
  oque: string[];
  colecao: string[];
  colecao_curta: string[];
  dataCriacao: string; // Data de criação do objeto
  dataModificacao: string; // Data de modificação do objeto
  associatedMedia: string[];
  repositorio: string;
  coordenadas: string;
  lat: string;
  lon: string;
  inicio: string;
  fim: string;
  // Dados básicos de cada dimensão (ver CAMPOS_BASICOS em dimapi.py).
  // Pessoa: datas aceitam AAAA, AAAA-MM ou AAAA-MM-DD; local = URI de um Lugar.
  dataNascimento?: string;
  dataMorte?: string;
  apelido?: string;
  localNascimento?: string;
  localNascimentoTitulo?: string;
  localMorte?: string;
  localMorteTitulo?: string;
  // Evento: Única, Semanal, Mensal, Semestral, Anual, Bienal ou Irregular.
  periodicidade?: string;
  // Lugar: títulos dos lugares maiores (relação "onde" entre lugares), só leitura.
  lugarMaior?: string;
  // "Outros dados": valores do vocabulário, { uri da propriedade: valor }.
  vocabulario?: Record<string, string>;
}

export function objetoDimensionalVazio(): ObjetoDimensional {
  return {
    id: '',
    obj: '',
    resumo: '',
    associatedMedia: [],
    assunto: '',
    dataCriacao: '',
    dataModificacao: '',
    descricao: '',
    onde: [],
    oque: [],
    quando: [],
    quem: [],
    colecao: [],
    colecao_curta: [],
    repositorio: '',
    temRelacao: [],
    tipo: { tipo: '', uri: '' },
    titulo: '',
    coordenadas: '',
    lat: '',
    lon: '',
    fim: '',
    inicio: '',
    dataNascimento: '',
    dataMorte: '',
    apelido: '',
    localNascimento: '',
    localNascimentoTitulo: '',
    localMorte: '',
    localMorteTitulo: '',
    periodicidade: '',
    lugarMaior: '',
    vocabulario: {},
  };
}

export interface Lugar {
  obj: string; // URI completa do objeto
  id: string; // ID do objeto (final da URI)
  titulo: string;
  resumo: string;
  descricao: string;
  temRelacao: string[];
  altura: number;
  largura: number;
  profundidade: number;
  peso: number;
  material: string;
  dataCriacao: string; // Data de criação do objeto
  dataModificacao: string; // Data de modificação do objeto
  colecao: string;
  associatedMedia: string[];
  repositorio: string;
  dimensao: string;
  lat: string;
  lon: string;
}

export interface Evento {
  obj: ObjetoDimensional;
  inicio: string;
  fim: string;
  periodicidade:
    | 'Única'
    | 'Semanal'
    | 'Mensal'
    | 'Semestral'
    | 'Anual'
    | 'Bienal'
    | 'Irregular';
}
export interface Arquivo {
  nome: string;
  uri: string;
}
export function ListaTipoDim(): Dimensao[] {
  const dim = ref([] as Dimensao[]);
  dim.value.push(DimMapping('pessoa'));
  dim.value.push(DimMapping('tempo'));
  dim.value.push(DimMapping('lugar'));
  dim.value.push(DimMapping('evento'));
  return dim.value;
}

export interface Relacao {
  uri: string;
  nome: string;
  prefixo: string;
  descricao: string;
}
export const QUEM = {
  descricao: 'Relacionar o objeto a uma Pessoa',
  nome: 'quem',
  prefixo: '@prefix obj: <http://guara.ueg.br/ontologias/v1/objetos#>',
  uri: 'http://guara.ueg.br/ontologias/v1/objetos#quem',
} as Relacao;
export const QUANDO = {
  descricao: 'Relacionar o objeto a um tempo',
  nome: 'quando',
  prefixo: '@prefix obj: <http://guara.ueg.br/ontologias/v1/quando#>',
  uri: 'http://guara.ueg.br/ontologias/v1/objetos#quando',
} as Relacao;
export const ONDE = {
  descricao: 'Relacionar o objeto a um lugar',
  nome: 'onde',
  prefixo: '@prefix obj: <http://guara.ueg.br/ontologias/v1/onde#>',
  uri: 'http://guara.ueg.br/ontologias/v1/objetos#onde',
} as Relacao;
export const OQUE = {
  descricao: 'Relacionar o objeto a um evento',
  nome: 'oque',
  prefixo: '@prefix obj: <http://guara.ueg.br/ontologias/v1/evento#>',
  // obj:oque, a relação central "o quê" da microontologia (antes o front
  // gravava obj:evento, que o back-end e a busca não reconhecem).
  uri: 'http://guara.ueg.br/ontologias/v1/objetos#oque',
} as Relacao;

export const FISICO = {
  descricao: 'Relacionar o objeto a um objeto físico',
  nome: 'fisico',
  prefixo: '@prefix obj: <http://guara.ueg.br/ontologias/v1/fisico#>',
  uri: 'http://guara.ueg.br/ontologias/v1/objetos#fisico',
} as Relacao;

export const MIDIA = {
  descricao: 'Relacionar o objeto a uma mídia',
  nome: 'associatedMedia',
  prefixo: '@prefix schema: <http://schema.org/>',
  uri: 'https://schema.org/associatedMedia',
} as Relacao;
export const LIGAR_COM = {
  descricao: 'Relacionar o objeto a um recurso externo',
  nome: 'relation',
  prefixo: '@prefix dc: <http://purl.org/dc/elements/1.1/relation>',
  uri: 'http://purl.org/dc/elements/1.1/relation',
} as Relacao;

export const PERTENCE_COLECAO = {
  descricao: 'Relacionar o objeto a uma coleção',
  nome: 'colecao',
  prefixo: '@prefix obj: <http://guara.ueg.br/ontologias/v1/fisico#>',
  uri: 'http://guara.ueg.br/ontologias/v1/objetos#colecao',
} as Relacao;

export function listaRelacoes() {
  const relacoes = ref([] as Relacao[]);
  relacoes.value.push(QUEM);
  relacoes.value.push(ONDE);
  relacoes.value.push(QUANDO);
  relacoes.value.push(OQUE);
  relacoes.value.push(MIDIA);
  relacoes.value.push(FISICO);
  relacoes.value.push(LIGAR_COM);
  relacoes.value.push(PERTENCE_COLECAO);
  return relacoes.value;
}

// Valores = nomes das classes na ontologia (obj:Museologico etc.).
export const tipos_fisicos = [
  { label: 'Bibliotecário', value: 'Bibliotecario' },
  { label: 'Arqueológico', value: 'Arqueologico' },
  { label: 'Museológico', value: 'Museologico' },
  { label: 'Arquivístico-Documental', value: 'ArquivisticoDocumental' },
  { label: 'Imagético-Sonoro', value: 'ImageticoSonoro' },
];

// Nomes usados antes da etapa 1 do vocabulário, ainda gravados em objetos
// que não passaram pelo script de migração.
const NOMES_ANTIGOS_TIPO_FISICO: Record<string, string> = {
  MuseuLogico: 'Museologico',
  'Arquivistico-Documental': 'ArquivisticoDocumental',
  'Imagetico-Sonoro': 'ImageticoSonoro',
};
export function normalizarTipoFisico(nome: string): string {
  return NOMES_ANTIGOS_TIPO_FISICO[nome] || nome;
}
export function uriTipoFisico(nome: string): string {
  return 'http://guara.ueg.br/ontologias/v1/objetos#' + normalizarTipoFisico(nome);
}
export function rotuloTipoFisico(nome: string): string {
  const valor = normalizarTipoFisico(nome);
  return tipos_fisicos.find((t) => t.value === valor)?.label || nome;
}

export interface LabelValue {
  label: string;
  value: string;
}
export interface Tripla {
  prefixo: string;
  id: string;
  propriedade: string;
  valor: string;
  complemento: string;
  tipo_recurso: string;
  titulo: string;
  propriedade_abreviada: string;
  tipoDimensao?:string;
  objAssociado?:string;
}
