<script setup lang="ts">
// Repositórios do Guará. Todos veem a lista e podem explorar um
// repositório; o adm também vê a situação de cada um (dataset no Fuseki,
// quantos objetos tem, quem tem acesso) e cria, altera, gerencia os
// curadores e remove o cadastro. Remover nunca apaga os dados do Fuseki.
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import axios from 'axios';
import { copyToClipboard, Notify } from 'quasar';
import { useAuthStore } from 'src/stores/auth-store';
import { Auth, Repositorio } from '../tipos';
import { LICENCAS_CONTEUDO, licencaDe } from 'src/services/licencas';
import {
  alterarRepositorio,
  criarCurador,
  criarRepositorio,
  desvincularCurador,
  enviarAvatarRepositorio,
  listarRepositorios,
  mensagemDeErro,
  removerRepositorio,
  situacaoRepositorios,
  SituacaoRepositorio,
  slugificar,
  vincularCurador,
} from 'src/services/api-repo';
import CampoSenha from 'src/components/CampoSenha.vue';
import {
  DICA_SENHA,
  gerarSenha,
  problemaSenha,
  redefinirSenhaUsuario,
} from 'src/services/api-senha';

const router = useRouter();
const auth = useAuthStore();
const ehAdmin = computed(() => auth.get.permissao === 'admin');
const logado = computed(() => !!auth.get.user);

const lista = ref<Repositorio[]>([]);
const situacao = ref<Record<string, SituacaoRepositorio>>({});
const semCadastro = ref<string[] | null>([]);
const carregando = ref(false);
const filtro = ref('');

function slugDaUri(uri: string): string {
  return uri.replace(/\/$/, '').split('/').pop() || '';
}
function avisar(mensagem: string, tipo: 'positive' | 'negative' | 'info' = 'positive') {
  Notify.create({ type: tipo, message: mensagem, position: 'top' });
}

async function carregar() {
  carregando.value = true;
  try {
    lista.value = await listarRepositorios();
    if (ehAdmin.value) {
      try {
        const dados = await situacaoRepositorios();
        situacao.value = Object.fromEntries(dados.repositorios.map((r) => [r.slug, r]));
        semCadastro.value = dados.datasets_sem_cadastro;
      } catch (erro) {
        avisar(`Não foi possível ler a situação dos repositórios: ${mensagemDeErro(erro)}`, 'negative');
      }
    }
  } finally {
    carregando.value = false;
  }
}
onMounted(carregar);

const listaFiltrada = computed(() => {
  const busca = filtro.value.trim().toLowerCase();
  if (!busca) return lista.value;
  return lista.value.filter((r) =>
    [r.nome, r.descricao, r.responsavel].some((t) => (t || '').toLowerCase().includes(busca))
  );
});
function situacaoDe(repo: Repositorio): SituacaoRepositorio | undefined {
  return situacao.value[slugDaUri(repo.uri)];
}
const conectado = computed(() => auth.get.repositorio_conectado?.uri || '');

// ---- Explorar ------------------------------------------------------------
// Visitante: entra no repositório, como na tela inicial. Logado: o
// repositório vem do login; os outros pedem para entrar de novo.
function explorar(repo: Repositorio) {
  if (!logado.value) {
    const sessao = { isLoggedIn: false, user: '', repositorio_conectado: repo } as Auth;
    auth.set(sessao);
  } else if (repo.uri !== conectado.value) {
    return;
  }
  router.push('/abrir-colecoes');
}

// ---- Criar e alterar ------------------------------------------------------
const formulario = ref({
  aberto: false,
  editando: false,
  slug: '',
  slugManual: false, // o adm mexeu no identificador
  slugFixo: false, // cadastrando um dataset que já existe
  nome: '',
  descricao: '',
  responsavel: '',
  contato: '',
  licenca: '',
  arquivo: null as File | null,
  salvando: false,
});
const opcoesLicenca = [
  { label: 'Não informada', value: '', caption: 'Quem quiser reutilizar precisa consultar a instituição.' },
  ...LICENCAS_CONTEUDO.map((l) => ({ label: l.sigla, value: l.uri, caption: l.resumo })),
];
const previaAvatar = computed(() =>
  formulario.value.arquivo ? URL.createObjectURL(formulario.value.arquivo) : ''
);
const slugsCadastrados = computed(() => new Set(lista.value.map((r) => slugDaUri(r.uri))));
const slugEmUso = computed(
  () =>
    !formulario.value.editando &&
    !formulario.value.slugFixo &&
    slugsCadastrados.value.has(formulario.value.slug)
);
const slugSemCadastro = computed(
  () =>
    !formulario.value.editando &&
    !!semCadastro.value?.includes(formulario.value.slug)
);

function novoRepositorio(slugExistente = '') {
  formulario.value = {
    aberto: true,
    editando: false,
    slug: slugExistente,
    slugManual: !!slugExistente,
    slugFixo: !!slugExistente,
    nome: '',
    descricao: '',
    responsavel: '',
    contato: '',
    licenca: '',
    arquivo: null,
    salvando: false,
  };
}
function editar(repo: Repositorio) {
  formulario.value = {
    aberto: true,
    editando: true,
    slug: slugDaUri(repo.uri),
    slugManual: true,
    slugFixo: true,
    nome: repo.nome,
    descricao: repo.descricao,
    responsavel: repo.responsavel,
    contato: repo.contato,
    licenca: repo.licenca || '',
    arquivo: null,
    salvando: false,
  };
}
function aoMudarNome(nome: string | number | null) {
  if (!formulario.value.slugManual) formulario.value.slug = slugificar(String(nome || ''));
}
function aoMudarSlug(valor: string | number | null) {
  formulario.value.slugManual = true;
  formulario.value.slug = slugificar(String(valor || ''));
}

async function salvar() {
  const f = formulario.value;
  if (!f.nome.trim() || !f.slug || slugEmUso.value) return;
  const dados = {
    nome: f.nome.trim(),
    descricao: f.descricao.trim(),
    contato: f.contato.trim(),
    responsavel: f.responsavel.trim(),
    licenca: f.licenca,
  };
  f.salvando = true;
  try {
    let slug = f.slug;
    if (f.editando) {
      await alterarRepositorio(slug, dados);
      avisar('Repositório alterado.');
    } else {
      const resposta = await criarRepositorio(slug, dados);
      slug = resposta.slug;
      avisar(resposta.aviso ? resposta.message : `Repositório "${dados.nome}" criado.`,
        resposta.aviso ? 'info' : 'positive');
    }
    if (f.arquivo) {
      try {
        await enviarAvatarRepositorio(slug, f.arquivo);
      } catch (erro) {
        avisar(`Os dados foram salvos, mas a imagem não: ${mensagemDeErro(erro)}`, 'negative');
      }
    }
    f.aberto = false;
    await carregar();
    // Repositório novo: já oferece os curadores.
    if (!f.editando) {
      const criado = lista.value.find((r) => slugDaUri(r.uri) === slug);
      if (criado) abrirCuradores(criado);
    }
  } catch (erro) {
    // O Fuseki só deixa criar dataset no próprio servidor: mostra o comando.
    const comando = axios.isAxiosError(erro) ? erro.response?.data?.comando_servidor : '';
    if (comando) {
      datasetNoServidor.value = { aberto: true, comando };
    } else {
      avisar(`Não foi possível salvar: ${mensagemDeErro(erro)}`, 'negative');
    }
  } finally {
    f.salvando = false;
  }
}

// Criar o dataset no servidor (quando o Fuseki recusa a API) e tentar de novo.
const datasetNoServidor = ref({ aberto: false, comando: '' });
async function copiarComando() {
  await copyToClipboard(datasetNoServidor.value.comando);
  avisar('Comando copiado.', 'info');
}
async function tentarDeNovo() {
  datasetNoServidor.value.aberto = false;
  await salvar();
}

// ---- Curadores -------------------------------------------------------------
const curadores = ref({
  aberto: false,
  repo: null as Repositorio | null,
  email: '',
  novo: { username: '', email: '', password: '', permissao: 'curador' },
  criando: false,
  ocupado: false,
});
const curadoresDoRepo = computed(() =>
  curadores.value.repo ? situacaoDe(curadores.value.repo)?.curadores || [] : []
);
function abrirCuradores(repo: Repositorio) {
  curadores.value = {
    aberto: true,
    repo,
    email: '',
    novo: { username: '', email: '', password: '', permissao: 'curador' },
    criando: false,
    ocupado: false,
  };
}
async function acaoCurador(acao: () => Promise<unknown>, sucesso: string) {
  curadores.value.ocupado = true;
  try {
    await acao();
    avisar(sucesso);
    await carregar();
    return true;
  } catch (erro) {
    avisar(mensagemDeErro(erro), 'negative');
    return false;
  } finally {
    curadores.value.ocupado = false;
  }
}
async function vincular() {
  const repo = curadores.value.repo;
  const email = curadores.value.email.trim();
  if (!repo || !email) return;
  if (await acaoCurador(() => vincularCurador(slugDaUri(repo.uri), email), 'Acesso concedido.')) {
    curadores.value.email = '';
  }
}
async function desvincular(usuario: { slug: string; username: string }) {
  const repo = curadores.value.repo;
  if (!repo) return;
  await acaoCurador(
    () => desvincularCurador(slugDaUri(repo.uri), usuario.slug),
    `${usuario.username} não tem mais acesso a ${repo.nome}.`
  );
}
// A senha inicial segue a mesma regra da troca de senha.
const erroSenhaInicial = computed(() => {
  const novo = curadores.value.novo;
  return novo.password
    ? problemaSenha(novo.password, { email: novo.email, username: novo.username })
    : '';
});
async function criarNovoCurador() {
  const repo = curadores.value.repo;
  const novo = curadores.value.novo;
  if (!repo || !novo.username.trim() || !novo.email.trim() || !novo.password) return;
  if (erroSenhaInicial.value) return;
  const ok = await acaoCurador(
    () => criarCurador(slugDaUri(repo.uri), { ...novo, username: novo.username.trim(), email: novo.email.trim() }),
    'Curador salvo.'
  );
  if (ok) {
    curadores.value.criando = false;
    curadores.value.novo = { username: '', email: '', password: '', permissao: 'curador' };
  }
}

// ---- Redefinir senha -------------------------------------------------------
// O adm define a senha nova (digitada ou gerada) e a passa ao usuário.
const redefinicao = ref({
  aberto: false,
  usuario: null as { slug: string; username: string; email: string } | null,
  senha: '',
  ocupado: false,
});
const contextoRedefinicao = computed(() => ({
  email: redefinicao.value.usuario?.email || '',
  username: redefinicao.value.usuario?.username || '',
}));
const erroSenhaNova = computed(() =>
  redefinicao.value.senha
    ? problemaSenha(redefinicao.value.senha, contextoRedefinicao.value)
    : ''
);
function abrirRedefinicao(usuario: { slug: string; username: string; email: string }) {
  redefinicao.value = {
    aberto: true,
    usuario,
    senha: gerarSenha({ email: usuario.email, username: usuario.username }),
    ocupado: false,
  };
}
async function copiarSenhaNova() {
  await copyToClipboard(redefinicao.value.senha);
  avisar('Senha copiada.', 'info');
}
async function redefinir() {
  const { usuario, senha } = redefinicao.value;
  if (!usuario || !senha || erroSenhaNova.value) return;
  redefinicao.value.ocupado = true;
  try {
    await redefinirSenhaUsuario(usuario.slug, senha);
    avisar(
      `Senha de ${usuario.username} redefinida. Passe a senha nova a ${usuario.username} por um canal seguro.`
    );
    redefinicao.value.aberto = false;
  } catch (erro) {
    avisar(mensagemDeErro(erro), 'negative');
  } finally {
    redefinicao.value.ocupado = false;
  }
}

// ---- Remover ---------------------------------------------------------------
const remocao = ref({ aberto: false, repo: null as Repositorio | null, confirmacao: '', ocupado: false });
const confirmacaoConfere = computed(
  () =>
    !!remocao.value.repo &&
    remocao.value.confirmacao.trim().toLowerCase() === remocao.value.repo.nome.trim().toLowerCase()
);
function abrirRemocao(repo: Repositorio) {
  remocao.value = { aberto: true, repo, confirmacao: '', ocupado: false };
}
async function remover() {
  const repo = remocao.value.repo;
  if (!repo || !confirmacaoConfere.value) return;
  remocao.value.ocupado = true;
  try {
    const resposta = await removerRepositorio(slugDaUri(repo.uri), remocao.value.confirmacao);
    const partes = [`"${repo.nome}" saiu do cadastro.`];
    if (resposta.curadores_desvinculados.length) {
      partes.push(`Acesso retirado de: ${resposta.curadores_desvinculados.join(', ')}.`);
    }
    if (resposta.dataset_mantido) partes.push('Os dados continuam no Fuseki.');
    avisar(partes.join(' '));
    remocao.value.aberto = false;
    await carregar();
  } catch (erro) {
    avisar(mensagemDeErro(erro), 'negative');
  } finally {
    remocao.value.ocupado = false;
  }
}
</script>

<template>
  <q-page class="repositorios q-pa-md">
    <div class="repositorios-cabecalho">
      <div>
        <div class="text-h6 text-weight-bold">Repositórios</div>
        <div class="text-body2 text-grey-8">
          Acervos da rede Guará. Cada um tem seus objetos, coleções e curadores.
        </div>
      </div>
      <q-space />
      <q-input
        v-model="filtro"
        dense
        outlined
        clearable
        placeholder="Filtrar"
        class="repositorios-filtro"
      >
        <template #prepend><q-icon name="search" /></template>
      </q-input>
      <q-btn
        v-if="ehAdmin"
        unelevated
        color="primary"
        icon="add"
        label="Novo repositório"
        no-caps
        @click="novoRepositorio()"
      />
    </div>

    <!-- Datasets no Fuseki sem cadastro (só adm) -->
    <q-banner
      v-if="ehAdmin && semCadastro && semCadastro.length"
      rounded
      dense
      class="bg-blue-1 text-blue-10 q-mb-md"
    >
      <template #avatar><q-icon name="info" /></template>
      Datasets no Fuseki sem cadastro de repositório:
      <q-chip
        v-for="slug in semCadastro"
        :key="slug"
        dense
        clickable
        icon="add"
        color="white"
        @click="novoRepositorio(slug)"
      >
        {{ slug }}
        <q-tooltip>Cadastrar como repositório (os dados que já estão lá são mantidos)</q-tooltip>
      </q-chip>
    </q-banner>
    <div v-if="ehAdmin && semCadastro === null" class="text-caption text-grey-7 q-mb-md">
      A lista de datasets do Fuseki sem cadastro não está disponível: a administração do
      Fuseki só aceita pedidos do próprio servidor.
    </div>

    <div v-if="carregando && !lista.length" class="row justify-center q-pa-lg">
      <q-spinner color="primary" size="32px" />
    </div>

    <div class="repositorios-grade">
      <q-card
        v-for="repo in listaFiltrada"
        :key="repo.uri"
        flat
        bordered
        class="repositorio-cartao"
        :class="{ 'repositorio-cartao--conectado': repo.uri === conectado }"
      >
        <q-card-section class="row no-wrap items-start q-gutter-sm">
          <q-avatar size="48px" color="blue-grey-1" text-color="primary">
            <img v-if="repo.imagem" :src="repo.imagem" alt="" />
            <q-icon v-else name="storage" />
          </q-avatar>
          <div class="col">
            <div class="text-subtitle1 text-weight-bold">{{ repo.nome }}</div>
            <div class="text-caption text-grey-7">{{ slugDaUri(repo.uri) }}</div>
          </div>
          <q-badge v-if="repo.uri === conectado" color="teal" label="Conectado" />
        </q-card-section>

        <q-card-section class="q-pt-none">
          <div class="text-body2 repositorio-descricao">
            {{ repo.descricao || 'Sem descrição.' }}
          </div>
          <div class="q-mt-sm">
            <q-chip
              v-if="licencaDe(repo.licenca)"
              dense
              outline
              color="grey-8"
              icon="copyright"
              clickable
              tag="a"
              :href="repo.licenca"
              target="_blank"
              rel="noopener license"
            >
              {{ licencaDe(repo.licenca)?.sigla }}
              <q-tooltip>{{ licencaDe(repo.licenca)?.resumo }}</q-tooltip>
            </q-chip>
            <span v-else class="text-caption text-grey-6">Licença do conteúdo não informada</span>
          </div>
          <div v-if="repo.responsavel || repo.contato" class="text-caption text-grey-8 q-mt-sm">
            <span v-if="repo.responsavel"><q-icon name="person" /> {{ repo.responsavel }}</span>
            <span v-if="repo.contato" class="q-ml-md"><q-icon name="mail" /> {{ repo.contato }}</span>
          </div>
        </q-card-section>

        <!-- Situação (adm) -->
        <q-card-section v-if="ehAdmin && situacaoDe(repo)" class="q-pt-none">
          <div class="repositorio-situacao">
            <q-chip
              v-if="situacaoDe(repo)?.dataset_existe === false"
              dense
              color="red-1"
              text-color="negative"
              icon="error_outline"
            >
              Sem dataset no Fuseki
              <q-tooltip>O cadastro existe, mas os dados não: ninguém consegue usar este repositório.</q-tooltip>
            </q-chip>
            <template v-else-if="situacaoDe(repo)?.contagens">
              <q-chip dense icon="inventory_2">
                {{ situacaoDe(repo)?.contagens?.fisicos }} físicos
              </q-chip>
              <q-chip dense icon="hub">
                {{ situacaoDe(repo)?.contagens?.dimensionais }} dimensionais
              </q-chip>
            </template>
            <q-chip dense icon="group" clickable @click="abrirCuradores(repo)">
              {{ situacaoDe(repo)?.curadores.length || 0 }} com acesso
            </q-chip>
          </div>
        </q-card-section>

        <q-space />
        <q-separator />
        <q-card-actions>
          <q-btn
            flat
            no-caps
            color="primary"
            icon="explore"
            label="Explorar"
            :disable="logado && repo.uri !== conectado"
            @click="explorar(repo)"
          >
            <q-tooltip v-if="logado && repo.uri !== conectado">
              Para trabalhar neste repositório, entre por ele no login.
            </q-tooltip>
          </q-btn>
          <q-space />
          <template v-if="ehAdmin">
            <q-btn flat round dense icon="group" @click="abrirCuradores(repo)">
              <q-tooltip>Curadores</q-tooltip>
            </q-btn>
            <q-btn flat round dense icon="edit" @click="editar(repo)">
              <q-tooltip>Alterar</q-tooltip>
            </q-btn>
            <q-btn flat round dense icon="delete_outline" color="negative" @click="abrirRemocao(repo)">
              <q-tooltip>Remover do cadastro</q-tooltip>
            </q-btn>
          </template>
        </q-card-actions>
      </q-card>
    </div>
    <div v-if="!carregando && !listaFiltrada.length" class="text-grey-7 q-pa-md">
      Nenhum repositório{{ filtro ? ' com esse filtro' : '' }}.
    </div>

    <!-- Criar / alterar -->
    <q-dialog v-model="formulario.aberto" persistent>
      <q-card style="width: 560px; max-width: 94vw">
        <q-toolbar>
          <q-toolbar-title>
            {{ formulario.editando ? 'Alterar repositório' : 'Novo repositório' }}
          </q-toolbar-title>
          <q-btn icon="close" flat round dense v-close-popup :disable="formulario.salvando" />
        </q-toolbar>
        <q-card-section class="q-gutter-y-md">
          <q-input
            v-model="formulario.nome"
            label="Nome"
            outlined
            autofocus
            hint="Como aparece para todos. Ex.: Jornal Força Jovem"
            @update:model-value="aoMudarNome"
          />
          <q-input
            :model-value="formulario.slug"
            label="Identificador"
            outlined
            :readonly="formulario.slugFixo"
            :error="slugEmUso"
            error-message="Já existe um repositório com esse identificador."
            @update:model-value="aoMudarSlug"
          >
            <template #hint>
              <span v-if="formulario.editando">O identificador não muda depois de criado.</span>
              <span v-else-if="slugSemCadastro">
                Esse dataset já existe no Fuseki: ele será só cadastrado, com os dados que tem.
              </span>
              <span v-else>
                Não muda depois de criado. Endereço SPARQL:
                <code>/api/sparql/{{ formulario.slug || '…' }}</code>
              </span>
            </template>
          </q-input>
          <q-input v-model="formulario.descricao" label="Descrição" outlined autogrow />
          <div class="row q-col-gutter-sm">
            <q-input v-model="formulario.responsavel" label="Responsável" outlined class="col-12 col-sm-6" />
            <q-input v-model="formulario.contato" label="Contato" outlined class="col-12 col-sm-6" />
          </div>
          <q-select
            v-model="formulario.licenca"
            :options="opcoesLicenca"
            emit-value
            map-options
            outlined
            label="Licença do conteúdo"
            hint="Vale para os metadados e as mídias deste acervo. O código do Guará é AGPL-3.0, à parte."
          >
            <template #prepend><q-icon name="copyright" /></template>
            <template #option="scope">
              <q-item v-bind="scope.itemProps">
                <q-item-section>
                  <q-item-label>{{ scope.opt.label }}</q-item-label>
                  <q-item-label caption>{{ scope.opt.caption }}</q-item-label>
                </q-item-section>
              </q-item>
            </template>
          </q-select>
          <div class="row items-center q-gutter-sm">
            <q-avatar v-if="previaAvatar" size="48px"><img :src="previaAvatar" alt="" /></q-avatar>
            <q-file
              v-model="formulario.arquivo"
              label="Imagem (opcional)"
              outlined
              dense
              clearable
              accept="image/*"
              class="col"
            >
              <template #prepend><q-icon name="image" /></template>
            </q-file>
          </div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup :disable="formulario.salvando" />
          <q-btn
            unelevated
            color="primary"
            :label="formulario.editando ? 'Salvar' : 'Criar repositório'"
            :loading="formulario.salvando"
            :disable="!formulario.nome.trim() || !formulario.slug || slugEmUso"
            @click="salvar"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Dataset criado no servidor -->
    <q-dialog v-model="datasetNoServidor.aberto" persistent>
      <q-card style="width: 640px; max-width: 94vw">
        <q-card-section class="row items-center no-wrap">
          <q-icon name="dns" color="primary" size="28px" class="q-mr-sm" />
          <div class="text-h6">Crie o dataset no servidor</div>
        </q-card-section>
        <q-card-section class="q-pt-none text-body2">
          <p>
            O Fuseki só deixa criar datasets por pedidos do próprio servidor. No terminal do
            servidor, rode o comando abaixo (ele pede a senha de administrador do Fuseki):
          </p>
          <div class="comando-servidor">
            <code>{{ datasetNoServidor.comando }}</code>
            <q-btn flat round dense icon="content_copy" @click="copiarComando">
              <q-tooltip>Copiar</q-tooltip>
            </q-btn>
          </div>
          <p class="q-mt-md q-mb-none">
            Depois, clique em <b>Já criei, cadastrar</b>: o Guará encontra o dataset e só
            faz o cadastro. Nada foi gravado até agora.
          </p>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Fechar" v-close-popup />
          <q-btn
            unelevated
            color="primary"
            label="Já criei, cadastrar"
            :loading="formulario.salvando"
            @click="tentarDeNovo"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Redefinir senha -->
    <q-dialog v-model="redefinicao.aberto">
      <q-card style="width: 460px; max-width: 94vw">
        <q-toolbar>
          <q-icon name="key" size="24px" class="q-mr-sm" />
          <q-toolbar-title>Redefinir a senha de {{ redefinicao.usuario?.username }}</q-toolbar-title>
          <q-btn icon="close" flat round dense v-close-popup />
        </q-toolbar>
        <q-form @submit.prevent="redefinir">
          <q-card-section class="q-gutter-y-sm">
            <div class="text-caption text-grey-8">{{ redefinicao.usuario?.email }}</div>
            <CampoSenha v-model="redefinicao.senha" label="Senha nova" :erro="erroSenhaNova">
              <template #append>
                <q-icon name="content_copy" class="cursor-pointer q-ml-sm" @click="copiarSenhaNova">
                  <q-tooltip>Copiar</q-tooltip>
                </q-icon>
                <q-icon name="casino" class="cursor-pointer q-ml-sm" @click="redefinicao.senha = gerarSenha(contextoRedefinicao)">
                  <q-tooltip>Gerar outra</q-tooltip>
                </q-icon>
              </template>
            </CampoSenha>
            <div class="text-caption text-grey-7">
              Já vem uma senha gerada; você pode trocar por outra. As sessões abertas de
              {{ redefinicao.usuario?.username }} serão encerradas. O Guará não envia a senha:
              passe-a por um canal seguro e peça para a pessoa trocá-la em "Minha senha".
            </div>
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat label="Cancelar" v-close-popup />
            <q-btn
              unelevated
              color="primary"
              label="Redefinir"
              type="submit"
              :loading="redefinicao.ocupado"
              :disable="!redefinicao.senha || !!erroSenhaNova"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- Curadores -->
    <q-dialog v-model="curadores.aberto">
      <q-card style="width: 560px; max-width: 94vw">
        <q-toolbar>
          <q-toolbar-title>Curadores de {{ curadores.repo?.nome }}</q-toolbar-title>
          <q-btn icon="close" flat round dense v-close-popup />
        </q-toolbar>
        <q-card-section>
          <div class="text-caption text-grey-8 q-mb-xs">Com acesso</div>
          <q-list bordered separator class="rounded-borders">
            <q-item v-for="usuario in curadoresDoRepo" :key="usuario.slug">
              <q-item-section avatar><q-icon name="person" /></q-item-section>
              <q-item-section>
                <q-item-label>{{ usuario.username }}</q-item-label>
                <q-item-label caption>{{ usuario.email }} · {{ usuario.permissao }}</q-item-label>
              </q-item-section>
              <q-item-section side class="row no-wrap items-center">
                <q-btn
                  flat
                  round
                  dense
                  icon="key"
                  :disable="curadores.ocupado"
                  @click="abrirRedefinicao(usuario)"
                >
                  <q-tooltip>Redefinir a senha</q-tooltip>
                </q-btn>
              </q-item-section>
              <q-item-section side>
                <q-btn
                  flat
                  round
                  dense
                  icon="link_off"
                  color="negative"
                  :disable="curadores.ocupado"
                  @click="desvincular(usuario)"
                >
                  <q-tooltip>Tirar o acesso (a conta continua)</q-tooltip>
                </q-btn>
              </q-item-section>
            </q-item>
            <q-item v-if="!curadoresDoRepo.length">
              <q-item-section class="text-grey-7">Ninguém tem acesso ainda.</q-item-section>
            </q-item>
          </q-list>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <div class="text-caption text-grey-8 q-mb-xs">Dar acesso a quem já tem conta</div>
          <div class="row q-gutter-sm items-start">
            <q-input
              v-model="curadores.email"
              dense
              outlined
              label="E-mail do usuário"
              class="col"
              @keyup.enter="vincular"
            />
            <q-btn
              unelevated
              color="primary"
              label="Dar acesso"
              no-caps
              :loading="curadores.ocupado"
              :disable="!curadores.email.trim()"
              @click="vincular"
            />
          </div>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <q-btn
            v-if="!curadores.criando"
            flat
            no-caps
            color="primary"
            icon="person_add"
            label="Criar uma conta nova"
            @click="curadores.criando = true"
          />
          <div v-else class="q-gutter-y-sm">
            <div class="text-caption text-grey-8">Conta nova, com acesso a este repositório</div>
            <q-input v-model="curadores.novo.username" dense outlined label="Nome de usuário" />
            <q-input v-model="curadores.novo.email" dense outlined label="E-mail" type="email" />
            <CampoSenha v-model="curadores.novo.password" label="Senha inicial" :erro="erroSenhaInicial">
              <template #append>
                <q-icon
                  name="casino"
                  class="cursor-pointer q-ml-sm"
                  @click="
                    curadores.novo.password = gerarSenha({
                      email: curadores.novo.email,
                      username: curadores.novo.username,
                    })
                  "
                >
                  <q-tooltip>Gerar uma senha</q-tooltip>
                </q-icon>
              </template>
            </CampoSenha>
            <div class="text-caption text-grey-7">
              {{ DICA_SENHA }} Se a conta já existe, só o acesso é dado e a senha dela não muda.
            </div>
            <q-select
              v-model="curadores.novo.permissao"
              dense
              outlined
              :options="['curador', 'admin']"
              label="Permissão"
            />
            <div class="row justify-end q-gutter-sm">
              <q-btn flat label="Cancelar" @click="curadores.criando = false" />
              <q-btn
                unelevated
                color="primary"
                label="Criar conta"
                :loading="curadores.ocupado"
                :disable="
                  !curadores.novo.username.trim() ||
                  !curadores.novo.email.trim() ||
                  !curadores.novo.password ||
                  !!erroSenhaInicial
                "
                @click="criarNovoCurador"
              />
            </div>
          </div>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Remover -->
    <q-dialog v-model="remocao.aberto" persistent>
      <q-card style="width: 520px; max-width: 94vw">
        <q-card-section class="row items-center no-wrap">
          <q-icon name="warning" color="negative" size="28px" class="q-mr-sm" />
          <div class="text-h6">Remover {{ remocao.repo?.nome }} do cadastro?</div>
        </q-card-section>
        <q-card-section class="q-pt-none text-body2">
          <p>
            O repositório deixa de aparecer no Guará e
            <template v-if="remocao.repo && situacaoDe(remocao.repo)?.curadores.length">
              {{ situacaoDe(remocao.repo)?.curadores.length }} pessoa(s) perdem o acesso a ele.
            </template>
            <template v-else>ninguém mais pode entrar por ele.</template>
          </p>
          <p v-if="remocao.repo && situacaoDe(remocao.repo)?.contagens">
            Os dados ({{ situacaoDe(remocao.repo)?.contagens?.fisicos }} objetos físicos e
            {{ situacaoDe(remocao.repo)?.contagens?.dimensionais }} dimensionais)
            <strong>continuam no Fuseki</strong>: dá para cadastrá-lo de novo depois.
            Apagar os dados é feito no servidor.
          </p>
          <q-input
            v-model="remocao.confirmacao"
            outlined
            dense
            :label="`Para confirmar, digite: ${remocao.repo?.nome}`"
            @keyup.enter="remover"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Cancelar" v-close-popup :disable="remocao.ocupado" />
          <q-btn
            unelevated
            color="negative"
            label="Remover do cadastro"
            :loading="remocao.ocupado"
            :disable="!confirmacaoConfere"
            @click="remover"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<style scoped>
.repositorios {
  max-width: 1200px;
  margin: 0 auto;
}
.repositorios-cabecalho {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.repositorios-filtro {
  width: 220px;
}
.repositorios-grade {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 14px;
}
.repositorio-cartao {
  display: flex;
  flex-direction: column;
}
.repositorio-cartao--conectado {
  border-color: var(--q-primary);
}
.repositorio-descricao {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.comando-servidor {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #f3f4f8;
  word-break: break-all;
}
.repositorio-situacao {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}
</style>
