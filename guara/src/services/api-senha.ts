// Senhas: o usuário troca a própria, o adm redefine a de outro usuário.
import axios from 'axios';
import apiConfig from 'src/apiConfig';
import { useAuthStore } from 'src/stores/auth-store';

// A mesma regra do back-end (app/senhas.py): mude os dois juntos.
// Pede tamanho e recusa senhas óbvias, sem exigir tipos de caractere.
export const SENHA_MINIMA = 10;
export const SENHA_MAXIMA = 128;
export const DICA_SENHA =
  'Pelo menos 10 caracteres. Use uma frase de três ou quatro palavras, por exemplo: festa do divino em goiás.';

// Já normalizadas (minúsculas, sem acento, só letras e números).
const SENHAS_COMUNS = new Set(
  `1234567890 0123456789 0987654321 9876543210 12345678910 123456789012
1111111111 0000000000 1234512345 1122334455 1q2w3e4r5t qwertyuiop
qwerty1234 qwerty12345 asdfghjkl1 asdfghjkla zxcvbnm123 abcdefghij
abcd123456 abc1234567 a123456789 password12 password123 password1234
passw0rd12 senha12345 senha123456 senha1234567 minhasenha minhasenha1
minhasenha123 mudar12345 mudarsenha alterar123 trocar1234 admin12345
admin123456 administrador administrator iloveyou12 teamo12345 brasil1234
brasil12345 flamengo123 corinthians palmeiras1 saopaulo123 deusefiel
jesuscristo welcome123 bemvindo123 letmein123 changeme12 goiania123
goias12345 universidade ueg1234567`.split(/\s+/)
);
const TERMOS_PROIBIDOS = ['guara'];

// Minúsculas, sem acento, só letras e números.
function normalizar(texto: string): string {
  return (texto || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^0-9a-z]/g, '');
}

export interface ContextoSenha {
  email?: string;
  username?: string;
  senhaAtual?: string;
}

// Mensagem se a senha nova não serve; '' se serve.
export function problemaSenha(
  senha: string,
  contexto: ContextoSenha = {}
): string {
  if (senha.length < SENHA_MINIMA) {
    return `Pelo menos ${SENHA_MINIMA} caracteres.`;
  }
  if (senha.length > SENHA_MAXIMA) {
    return `No máximo ${SENHA_MAXIMA} caracteres.`;
  }
  if (!senha.trim()) {
    return 'Não pode ser só espaços.';
  }
  if (contexto.senhaAtual !== undefined && senha === contexto.senhaAtual) {
    return 'Precisa ser diferente da atual.';
  }
  const normal = normalizar(senha);
  if (SENHAS_COMUNS.has(normal) || new Set(normal).size < 4) {
    return 'Fácil de adivinhar. Use uma frase de três ou quatro palavras.';
  }
  const email = contexto.email || '';
  const pessoais = [
    normalizar(email),
    normalizar(email.split('@')[0]),
    normalizar(contexto.username || ''),
  ];
  if (pessoais.some((p) => p.length >= 4 && normal.includes(p))) {
    return 'Não pode conter o e-mail ou o nome de usuário.';
  }
  if (TERMOS_PROIBIDOS.some((t) => normal.includes(t))) {
    return 'Não pode conter "guará".';
  }
  return '';
}

// Senha aleatória para o adm passar ao usuário. Sem caracteres que se
// confundem (0/O, 1/l/I) e sem viés: descarta sorteios fora do múltiplo.
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function sortearSenha(tamanho: number): string {
  const limite = 256 - (256 % ALFABETO.length);
  let senha = '';
  while (senha.length < tamanho) {
    const bytes = crypto.getRandomValues(new Uint8Array(tamanho * 2));
    for (const b of bytes) {
      if (b < limite && senha.length < tamanho) {
        senha += ALFABETO[b % ALFABETO.length];
      }
    }
  }
  return senha;
}
// Sorteia de novo no caso (raríssimo) de cair na regra, ex.: conter "guara".
export function gerarSenha(contexto: ContextoSenha = {}, tamanho = 14): string {
  let senha = sortearSenha(tamanho);
  while (problemaSenha(senha, contexto)) {
    senha = sortearSenha(tamanho);
  }
  return senha;
}

interface RespostaSenha {
  message: string;
  token?: string;
  validade?: string;
}

function cabecalhos() {
  return { headers: { Authorization: 'Bearer ' + useAuthStore().token } };
}

// Trocar a senha encerra as sessões; quando é a do próprio usuário, a
// resposta traz um token novo, que passa a valer aqui.
function atualizarSessao(resposta: RespostaSenha) {
  if (!resposta.token) return;
  const auth = useAuthStore();
  auth.set({
    ...auth.get,
    token: resposta.token,
    validade: resposta.validade || auth.get.validade,
  });
}

export async function trocarMinhaSenha(senhaAtual: string, senhaNova: string) {
  const r = await axios.post<RespostaSenha>(
    apiConfig.endpoints.minhaSenha,
    { senha_atual: senhaAtual, senha_nova: senhaNova },
    cabecalhos()
  );
  atualizarSessao(r.data);
  return r.data;
}

export async function redefinirSenhaUsuario(
  usuario: string,
  senhaNova: string
) {
  const r = await axios.post<RespostaSenha>(
    apiConfig.endpoints.redefinirSenha,
    { usuario, senha_nova: senhaNova },
    cabecalhos()
  );
  atualizarSessao(r.data);
  return r.data;
}
