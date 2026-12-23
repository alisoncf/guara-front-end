<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import EssentialLink, {
  EssentialLinkProps,
} from 'components/EssentialLink.vue';

import { useAuthStore } from 'src/stores/auth-store';
import DialogoMinhaSenha from 'components/DialogoMinhaSenha.vue';

defineOptions({
  name: 'MainLayout',
});

const router = useRouter();
const authStore = useAuthStore();

function alternarAcessoAdmin() {
  router.push(authStore.get.user ? '/logout' : '/login');
}

const linksList: EssentialLinkProps[] = [
  {
    title: 'Início',
    caption: 'Página Inicial',
    icon: 'home',
    link: '/',
  },
  {
    title: 'Login',
    caption: 'Acesso Administrativo',
    icon: 'login',
    link: '/login',
  },
  {
    title: 'Objetos e Coleções',
    caption: 'Pesquisar objetos e coleções',
    icon: 'category',
    link: '/abrir-colecoes',
  },
  {
    title: 'Vocabulário',
    caption: 'Campos de cada tipo de objeto',
    icon: 'menu_book',
    link: '/vocabulario',
  },
  {
    title: 'Organização e Estrutura',
    caption: 'Definição da estrutura do espaço de memória',
    icon: 'corporate_fare',
    link: '/organizacao-estrutura',
  },
  {
    title: 'Repositórios',
    caption: 'Acervos da rede (adm: criar e administrar)',
    icon: 'public',
    link: '/repositorios-amigos',
  },
  {
    title: 'Logout',
    caption: 'Sair do Guará',
    icon: 'logout',
    link: '/logout',
  },
];

const leftDrawerOpen = ref(false);
const minhaSenhaAberta = ref(false);

function toggleLeftDrawer() {
  leftDrawerOpen.value = !leftDrawerOpen.value;
}
</script>

<template>
  <q-layout view="hHh lpR fff">
    <q-header elevated class="bg-primary text-white elevated">
      <q-toolbar class="header-toolbar">
        <q-btn
          flat
          dense
          round
          icon="menu"
          aria-label="Menu"
          @click="toggleLeftDrawer"
          color="white"
        />

        <q-avatar size="68px" class="header-logo">
          <img src="../assets/guara.png" alt="Guará" />
        </q-avatar>

        <div class="header-titulo">
          <div class="header-titulo-principal">Guará</div>
          <div class="header-titulo-sub">
            Sistema de Informação do Patrimônio Cultural
          </div>
        </div>

        <q-space />

        <q-btn
          flat
          dense
          round
          :icon="authStore.get.user ? 'logout' : 'login'"
          color="white"
          :aria-label="authStore.get.user ? 'Sair' : 'Acesso administrativo'"
          @click="alternarAcessoAdmin"
        >
          <q-tooltip>{{
            authStore.get.user ? 'Sair' : 'Acesso administrativo'
          }}</q-tooltip>
        </q-btn>
      </q-toolbar>
      <q-tabs
        align="left"
        style="font-size: 13px; height: 35px; margin-top: 0px; padding: 0px"
      >
        <q-route-tab to="/" label="Início" />
        <q-route-tab to="/organizacao-estrutura" label="Catálogo" />
        <q-route-tab to="/abrir-colecoes" label="Explorar coleções" />
      </q-tabs>
    </q-header>

    <q-drawer
      v-if="!!authStore.get.user"
      v-model="leftDrawerOpen"
      show-if-above
      bordered
    >
      <q-list>
        <q-item-label header></q-item-label>
        <EssentialLink
          v-for="link in linksList"
          :key="link.title"
          v-bind="link"
        />
        <q-item clickable @click="minhaSenhaAberta = true">
          <q-item-section avatar>
            <q-icon name="key" />
          </q-item-section>
          <q-item-section>
            <q-item-label>Minha senha</q-item-label>
            <q-item-label caption>Trocar a senha de acesso</q-item-label>
          </q-item-section>
        </q-item>
      </q-list>
    </q-drawer>
    <DialogoMinhaSenha v-model="minhaSenhaAberta" />

    <q-page-container>
      <router-view />
    </q-page-container>
    <q-footer class="bg-head-and-foot text-black" style="height: 40px">
      <q-toolbar class="q-pa-xs" style="min-height: 40px; padding: 0 8px">
        <div class="footer-texto">
          <div v-if="authStore.get.isLoggedIn" class="row items-center no-wrap">
            <q-avatar size="20px" class="q-mr-xs">
              <img src="../assets/guara.png" alt="" />
            </q-avatar>
            <span class="footer-texto-linha">
              Guará - {{ authStore.get.email }} conectado em #{{
                authStore.get.repositorio_conectado.nome
              }}
            </span>
          </div>
          <div v-else class="footer-texto-linha">
            {{ authStore.get.repositorio_conectado.nome }}
          </div>
        </div>

        <q-space />

        <a
          href="https://www.gnu.org/licenses/agpl-3.0.html"
          target="_blank"
          rel="noopener license"
          class="footer-licenca gt-xs"
          title="O código do Guará é software livre (AGPL-3.0). O conteúdo de cada repositório segue a licença informada por ele."
          >Código livre · AGPL-3.0</a
        >

        <img
          src="../assets/cmg.gif"
          class="footer-logo-parceiro gt-xs"
          alt=""
        />
      </q-toolbar>
    </q-footer>

    <q-notifications />
  </q-layout>
</template>

<style scoped>
.header-toolbar {
  min-height: 48px;
  padding: 4px 8px;
  gap: 10px;
}
.header-logo {
  flex-shrink: 0;
  background: #ffffff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
}
.header-logo img {
  object-fit: cover;
}
.header-titulo {
  flex: 1 1 auto;
  min-width: 0;
  line-height: 1.2;
}
.header-titulo-principal {
  font-weight: 700;
  font-size: 17px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.header-titulo-sub {
  font-size: 11px;
  opacity: 0.85;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.footer-texto {
  min-width: 0;
  flex: 1 1 auto;
  font-size: 13px;
  line-height: 1;
  overflow: hidden;
  color: #ffffff;
}
.footer-texto-linha {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

}
.footer-licenca {
  flex-shrink: 0;
  margin-right: 12px;
  font-size: 12px;
  color: #ffffff;
  opacity: 0.85;
  text-decoration: none;
}
.footer-licenca:hover {
  opacity: 1;
  text-decoration: underline;
}
.footer-logo-parceiro {
  flex-shrink: 0;
  height: 38px;
  width: auto;
  max-width: 90px;
  object-fit: contain;
  background: #ffffff;
  border-radius: 3px;
  padding: 2px 6px;
}

/* Em telas bem estreitas, esconde o subtítulo pra não espremer o logo do menu */
@media (max-width: 599px) {
  .header-titulo-sub {
    display: none;
  }
}
</style>
