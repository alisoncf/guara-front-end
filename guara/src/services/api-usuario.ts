import { ref } from 'vue';
import { Notify } from 'quasar';
import apiConfig from 'src/apiConfig';
import { useAuthStore } from 'src/stores/auth-store';
import { Auth } from 'src/pages/tipos';


const authStore = useAuthStore();
export async function efetuarLogin(
  email: string,
  password: string,
  repositorio: string,
  nome_repositorio: string
): Promise<Auth> {
  const url = apiConfig.endpoints.login;
  if (!email || !password) {
    Notify.create({
      type: 'negative',
      message: 'Email e senha são obrigatórios',
    });
    return {} as Auth;
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: email,
      password: password,
      repository: repositorio,
      name: nome_repositorio,
    }),
  });

  if (!response.ok) {
    // A API explica o motivo (senha errada, muitas tentativas...).
    let mensagem = '';
    try {
      mensagem = (await response.json())?.message || '';
    } catch {
      // resposta sem JSON
    }
    Notify.create({
      type: 'negative',
      message: mensagem || `Erro ao fazer login (${response.status}).`,
      timeout: response.status === 429 ? 10000 : 5000,
    });
    return {} as Auth;
  }
  console.log('inicio');
  const data = await response.json();
  const auth = ref({} as Auth);

  auth.value = data;
  auth.value.isLoggedIn = true;

  console.log('auth', auth.value.repositorio_conectado);
  if (data.token) {
    // O token fica só na sessão (auth-store), que acaba ao fechar o
    // navegador. Versões antigas também o gravavam no localStorage.
    localStorage.removeItem('authToken');
    if (auth.value) {
      authStore.set(auth.value);
    }
  } else {
    Notify.create({
      type: 'negative',
      message: 'Login falhou',
    });
  }

  return auth.value;
}
