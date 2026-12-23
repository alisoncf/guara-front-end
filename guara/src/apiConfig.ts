// src/apiConfig.js

const baseOnto = 'http://guara.ueg.br/ontologias/v1/objetos#';

// O navegador sempre fala com a MESMA origem do front (nunca direto com o
// backend) - isso evita CORS por completo. Quem faz a ponte de verdade é
// o servidor: o Nginx, em produção (ver nginx.conf.template e a variável
// BACKEND_URL no docker-compose.yml), e o dev server do Vite, em
// desenvolvimento (ver devServer.proxy no quasar.config.js).
const baseURL = '/api';

const apiConfig = {
  baseURL,
  endpoints: {
    recomendacao: {
      sugerir: baseURL + '/recomendacao/sugerir',
    },
    class: {
      list: baseURL + '/classapi/list',
      add: baseURL + '/classapi/adicionar_classe',
      update: baseURL + '/classapi/alterar_classe',
      delete: baseURL + '/classapi/excluir_classe',
    },
    repositorio: {
      create: baseURL + '/repositorios/create',
      uploadAvatar: baseURL + '/repositorios/upload_avatar',
      admin: baseURL + '/repositorios/admin',
      update: baseURL + '/repositorios/update',
      remove: baseURL + '/repositorios/remove',
      vincularCurador: baseURL + '/repositorios/curadores/vincular',
      desvincularCurador: baseURL + '/repositorios/curadores/desvincular',
    },
    dimensional: {
      create: baseURL + '/dim/create',
      list: baseURL + '/dim/list',
      listAll: baseURL + '/dim/listall',
      update: baseURL + '/dim/update',
    },
    relacao: {
      add: baseURL + '/relation/add',
      remove: baseURL + '/relation/remove',
      list: baseURL + '/relation/list',
    },
    fisico: {
      create: baseURL + '/fis/create',
      list: baseURL + '/fis/list',
      delete: baseURL + '/fis/delete',
      update: baseURL + '/fis/update',
    },
    vocabulario: {
      list: baseURL + '/vocabulario',
      valores: baseURL + '/vocabulario/valores',
    },
    midias: {
      list: baseURL + '/midias/list',
      upload: baseURL + '/uploadapi/upload',
      remove: baseURL + '/uploadapi/remove',
      getFile: baseURL + '/uploadapi/midias',
    },
    cidadeai: baseURL + '/ia/cidades',
    // Busca em linguagem natural (pública). A barra final evita o redirect do Flask.
    busca: baseURL + '/busca/',
    eventoai: baseURL + '/ia/eventos',

    listar_repo: baseURL + '/repositorios/list',
    login: baseURL + '/acesso/login',
    addUser: baseURL + '/acesso/add_user',
    // Trocar a própria senha / adm redefinir a senha de um usuário.
    minhaSenha: baseURL + '/acesso/senha',
    redefinirSenha: baseURL + '/acesso/admin/senha',
  },
  dimension: {
    Pessoa: baseOnto + 'Pessoa',
    Tempo: baseOnto + 'Tempo',
    Lugar: baseOnto + 'Lugar',
    Evento: baseOnto + 'Evento',
  },
};

export default apiConfig;
