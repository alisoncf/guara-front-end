// Vocabulário: perfis dos tipos de objeto e valores gravados num objeto.
// Rotas públicas (sem token): GET /vocabulario e GET /vocabulario/valores.
import axios from 'axios';
import { ref } from 'vue';
import apiConfig from '../apiConfig';
import {
  CampoVocabulario,
  PerfilVocabulario,
  camposParaTipos,
} from 'src/pages/objetos/vocabularioSchema';

// Os perfis mudam pouco: são buscados uma vez por sessão e compartilhados
// pelos diálogos. `perfisVocabulario` é reativo: os diálogos recalculam os
// campos quando a lista chega.
export const perfisVocabulario = ref<PerfilVocabulario[]>([]);
export const erroVocabulario = ref('');
export const carregandoVocabulario = ref(false);
let carga: Promise<PerfilVocabulario[]> | null = null;

export function carregarPerfis(forcar = false): Promise<PerfilVocabulario[]> {
  if (carga && !forcar) return carga;
  carregandoVocabulario.value = true;
  erroVocabulario.value = '';
  carga = axios
    .get(apiConfig.endpoints.vocabulario.list)
    .then((resposta) => {
      perfisVocabulario.value = resposta.data.perfis || [];
      return perfisVocabulario.value;
    })
    .catch((erro) => {
      erroVocabulario.value =
        erro?.response?.data?.message ||
        'Não foi possível carregar o vocabulário.';
      carga = null; // tenta de novo na próxima vez
      return [];
    })
    .finally(() => {
      carregandoVocabulario.value = false;
    });
  return carga;
}

// Todos os perfis, inclusive inativos (página pública de vocabulário).
export async function listarPerfisCompletos(): Promise<PerfilVocabulario[]> {
  const resposta = await axios.get(apiConfig.endpoints.vocabulario.list, {
    params: { inativos: 1 },
  });
  return resposta.data.perfis || [];
}

export function camposDosTipos(tipos: string[]): CampoVocabulario[] {
  return camposParaTipos(perfisVocabulario.value, tipos);
}

// Valores do vocabulário gravados no objeto: { uri da propriedade: valor }.
// Lança erro se a leitura falhar - quem chama não deve enviar valores
// vazios por cima do que está gravado.
export async function lerValoresVocabulario(
  objetoId: string,
  repositorio: string
): Promise<Record<string, string>> {
  const resposta = await axios.get(apiConfig.endpoints.vocabulario.valores, {
    params: { objetoId, repositorio },
  });
  return resposta.data.valores || {};
}
