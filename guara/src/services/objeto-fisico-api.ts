import {
  mostrarPopUpMidias,
  mostrarPopUpObjetoFis,
  normalizarTipoFisico,
  ObjetoFisico,
} from './../pages/objetos/manter-objeto';
import { useAuthStore } from 'src/stores/auth-store';
import { useDadosObjetoFisico } from 'src/stores/objeto-fisico';
// src/services/api.js

import axios from 'axios';
import apiConfig from '../apiConfig';

import { Dialog, Notify } from 'quasar';

import { ref } from 'vue';
import { dividirLista, textoAposUltimoChar } from 'src/pages/funcoes';

const authStore = useAuthStore();
const objetoStore = useDadosObjetoFisico();

export function gravarObjetoFisico(objeto: ObjetoFisico) {
  fetch(apiConfig.endpoints.fisico.create, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + authStore.token,
    },
    body: JSON.stringify({
      ...objeto,
      repository: authStore.get.repositorio_conectado.uri,
    }),
  })
    .then(async (response) => {
      if (!response.ok) {
        const errorMessage = await response.text(); // Lê o corpo da resposta para detalhes do erro
        throw new Error(
          `Erro ${response.status}: ${
            errorMessage || 'Não foi possível gravar o objeto.'
          }`
        );
      }
      return response.json(); // Se tudo estiver OK, parseia o JSON
    })
    .then((data) => {
      Notify.create({
        type: 'positive',
        message: 'Objeto criado com sucesso!',
        timeout: 3000,
      }); // Mostra notificação de sucesso
      // Abre o diálogo de mídias do objeto recém-criado
      objetoStore.setObjeto({
        ...objeto,
        id: data.id,
        repositorio: authStore.get.repositorio_conectado.uri,
      });
      mostrarPopUpObjetoFis.value = false;
      mostrarPopUpMidias.value = true;
    })
    .catch((error) => {
      console.error('Erro ao criar objeto:', error);
      Notify.create({
        type: 'negative',
        message: `Erro ao criar objeto: ${error.message}`,
        timeout: 5000,
      }); // Mostra notificação de erro
    });
}

// repositorioUri: override opcional - usado por quem precisa buscar num
// repositório que ainda não foi "conectado" (ex.: prévia na home antes de
// escolher/entrar num repositório). Sem ele, comportamento é o de sempre.
export async function pesquisarObjetosFisicos(
  obj: ObjetoFisico,
  repositorioUri?: string
) {
  const listaObj = ref([] as ObjetoFisico[]);
  const uri = repositorioUri || authStore.get.repositorio_conectado?.uri;

  if (!uri) {
    if (!repositorioUri) {
      Notify.create({
        type: 'negative',
        message: 'selecione um repositório',
        timeout: 5000,
      });
    }
    return [];
  }
  try {
    const response = await axios.post(apiConfig.endpoints.fisico.list, {
      keyword: obj.descricao,
      type: 'fisico',
      repository: uri,
    });

    listaObj.value = response.data.results.bindings.map((item: any) => ({
      obj: item.obj.value,
      titulo: item.titulo.value,
      resumo: item.resumo.value,
      colecao: dividirLista(item.colecao?.value)[0] || '',
      colecaoLista: dividirLista(item.colecao?.value),
      colecaoListaAbreviada: dividirLista(item.colecao?.value).map(
        (colecao: string) => textoAposUltimoChar(colecao, '#')
      ),
      descricao: item.descricao.value,
      tipoFisico: dividirLista(item.tipos?.value),
      repositorio: uri,
      tipoFisicoAbreviado: dividirLista(item.tipos?.value).map(
        (tipo: string) => normalizarTipoFisico(textoAposUltimoChar(tipo, '#'))
      ),
      id: textoAposUltimoChar(item.obj.value, '#'),
    })) as ObjetoFisico[];

    return listaObj.value;
  } catch (error) {
    Notify.create({
      type: 'negative',
      message: 'Erro ao buscar objetos: ' + error,
      timeout: 5000,
    });
    return [];
  }
}

export function deletarObjetoFisico(objeto: ObjetoFisico) {
  Dialog.create({
    title: 'Confirmação',
    message:
      'Tem certeza que deseja excluir o objeto físico ' +
      objeto.id +
      ' ' +
      objeto.titulo +
      '?',
    cancel: true,
    persistent: true,
  }).onOk(() => {
    const id = textoAposUltimoChar(objeto.id, '#');
    console.log('id-', id);
    fetch(`${apiConfig.endpoints.fisico.delete}`, {
      method: 'DELETE',
      headers: {
        Authorization: 'Bearer ' + authStore.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: id,
        repository: authStore.get.repositorio_conectado.uri,
      }),
    })
      .then(async (response) => {
        if (!response.ok) {
          const errorMessage = await response.text();
          throw new Error(
            `Erro ${response.status}: ${
              errorMessage || 'Não foi possível excluir o objeto.'
            }`
          );
        }
        return response.json();
      })
      .then(() => {
        Notify.create({
          type: 'positive',
          message: 'Objeto excluído com sucesso!',
          timeout: 3000,
        });
      })
      .catch((error) => {
        console.error('Erro ao excluir objeto:', error);
        Notify.create({
          type: 'negative',
          message: `Erro ao excluir objeto: ${error.message}`,
          timeout: 5000,
        });
      });
  });
}

export function atualizarObjetoFisico(objeto: ObjetoFisico) {
  Dialog.create({
    title: 'Confirmação',
    message: 'Tem certeza que deseja atualizar este objeto?',
    cancel: true,
    persistent: true,
  })
    .onOk(() => {
      objeto.id = textoAposUltimoChar(objeto.id, '#');
      fetch(apiConfig.endpoints.fisico.update, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + authStore.token,
        },
        body: JSON.stringify({
          ...objeto,
          repository: authStore.get.repositorio_conectado.uri,
        }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const errorMessage = await response.text();
            throw new Error(
              `Erro ${response.status}: ${
                errorMessage || 'Não foi possível atualizar o objeto.'
              }`
            );
          }
          return response.json();
        })
        .then(() => {
          Notify.create({
            type: 'positive',
            message: 'Objeto atualizado com sucesso!',
            timeout: 3000,
          });
        })
        .catch((error) => {
          console.error('Erro ao atualizar objeto:', error);
          Notify.create({
            type: 'negative',
            message: `Erro ao atualizar objeto: ${error.message}`,
            timeout: 5000,
          });
        });
    })
    .onCancel(() => {
      Notify.create({
        type: 'info',
        message: 'Atualização cancelada.',
      });
    });
}
