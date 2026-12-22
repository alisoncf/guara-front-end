// src/services/api.js

import axios from 'axios';
import apiConfig from '../apiConfig';

import { RepoQueryResult, Repositorio } from 'src/pages/tipos';
import { ref } from 'vue';
import { Notify } from 'quasar';
import { useAuthStore } from 'src/stores/auth-store';

export const repositorioSelecionado = ref({ nome: '' } as Repositorio);

export async function listarRepositorios(
  name?: string
): Promise<Repositorio[]> {
  const listaRepo = ref([] as Repositorio[]);
  const url = apiConfig.endpoints.listar_repo;

  try {
    const response = await axios.get<RepoQueryResult>(url, {
      params: name ? { name } : {}, // Envia name como parâmetro, se informado
    });

    listaRepo.value = response.data.results.bindings.map((item) => ({
      uri: item.uri.value,
      descricao: item.descricao?.value || '',
      contato: item.contato?.value || '',
      nome: item.nome?.value || '',
      responsavel: item.responsavel?.value || '',
      // O cadastro guarda o caminho do avatar na API (/uploadapi/...).
      imagem: item.avatar?.value ? apiConfig.baseURL + item.avatar.value : '',
      licenca: item.licenca?.value || '',
    }));
  } catch (error) {
    console.error('Erro ao buscar dados:', error);
    Notify.create({
      type: 'negative',
      message: 'Erro ao buscar os repositórios. Tente novamente.',
    });
  }

  return listaRepo.value;
}

// ---- Administração dos repositórios (só adm; o back-end também barra) ----

export interface CuradorRepositorio {
  slug: string;
  username: string;
  email: string;
  permissao: string;
}
export interface SituacaoRepositorio {
  slug: string;
  uri: string;
  nome: string;
  descricao: string;
  contato: string;
  responsavel: string;
  avatar: string;
  licenca: string;
  dataset_existe: boolean | null; // null: a API de admin do Fuseki não respondeu
  contagens: { fisicos: number; dimensionais: number } | null;
  curadores: CuradorRepositorio[];
}
export interface SituacaoAdmin {
  repositorios: SituacaoRepositorio[];
  datasets_sem_cadastro: string[] | null;
}

function cabecalhos() {
  return { headers: { Authorization: 'Bearer ' + useAuthStore().token } };
}
// Mensagem de erro da API, para mostrar ao adm.
export function mensagemDeErro(erro: unknown): string {
  if (axios.isAxiosError(erro)) {
    const mensagem = erro.response?.data?.message;
    if (typeof mensagem === 'string' && mensagem) return mensagem;
    return erro.message;
  }
  return String(erro);
}

export async function situacaoRepositorios(): Promise<SituacaoAdmin> {
  const r = await axios.get(apiConfig.endpoints.repositorio.admin, cabecalhos());
  return r.data;
}

export interface DadosRepositorio {
  nome: string;
  descricao: string;
  contato: string;
  responsavel: string;
  licenca: string; // URI, ou '' (não informada)
}
export async function criarRepositorio(
  slug: string,
  dados: DadosRepositorio
): Promise<{ slug: string; message: string; aviso?: string }> {
  const r = await axios.post(
    apiConfig.endpoints.repositorio.create,
    { uri: slug, ...dados },
    cabecalhos()
  );
  return r.data;
}
export async function alterarRepositorio(slug: string, dados: DadosRepositorio) {
  await axios.post(apiConfig.endpoints.repositorio.update, { slug, ...dados }, cabecalhos());
}
export async function enviarAvatarRepositorio(slug: string, arquivo: File) {
  const formulario = new FormData();
  formulario.append('uri', slug);
  formulario.append('avatar', arquivo);
  await axios.post(apiConfig.endpoints.repositorio.uploadAvatar, formulario, cabecalhos());
}
export async function removerRepositorio(
  slug: string,
  confirmacao: string
): Promise<{ curadores_desvinculados: string[]; dataset_mantido: boolean | null }> {
  const r = await axios.post(
    apiConfig.endpoints.repositorio.remove,
    { slug, confirmacao },
    cabecalhos()
  );
  return r.data;
}
export async function vincularCurador(slug: string, email: string) {
  await axios.post(apiConfig.endpoints.repositorio.vincularCurador, { slug, email }, cabecalhos());
}
export async function desvincularCurador(slug: string, usuario: string) {
  await axios.post(
    apiConfig.endpoints.repositorio.desvincularCurador,
    { slug, usuario },
    cabecalhos()
  );
}
export async function criarCurador(
  slug: string,
  dados: { username: string; email: string; password: string; permissao: string }
) {
  await axios.post(apiConfig.endpoints.addUser, { ...dados, repo: slug }, cabecalhos());
}

// O mesmo slug que o back-end gera (app/consultas.py, slugificar):
// minúsculas, sem acento, e o que não for letra ou número vira "_".
export function slugificar(texto: string): string {
  const slug = texto
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || 'repo';
}
