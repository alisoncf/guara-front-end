// src/services/api.js

import axios from 'axios';
import apiConfig from '../apiConfig';

import { RepoQueryResult, Repositorio } from 'src/pages/tipos';
import { ref } from 'vue';
import { Notify } from 'quasar';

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
      imagem: item.imagem?.value,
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
