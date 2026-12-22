// Coleções de um objeto (físico ou dimensional): a relação obj:colecao com
// uma classe da estrutura do acervo. Lida e gravada pelas rotas de
// relação, para os dois tipos de objeto funcionarem igual - inclusive na
// edição, que a rota de atualizar o objeto físico não altera.
import { ref } from 'vue';
import { listarClasses } from 'src/services/api';
import {
  ligarRelacao,
  pesquisarRelacoes,
  removerRelacao,
} from 'src/services/api-objeto-dim';
import { ClasseComum } from '../tipos';
import { textoAposUltimoChar } from '../funcoes';
import { PERTENCE_COLECAO, Tripla } from './manter-objeto';

// Lista das coleções do repositório conectado, lida uma vez por repositório.
export const listaColecoes = ref<ClasseComum[]>([]);
let repositorioDaLista = '';
export async function carregarListaColecoes(repositorioUri: string) {
  if (repositorioDaLista === repositorioUri && listaColecoes.value.length) return;
  listaColecoes.value = await listarClasses('', true);
  repositorioDaLista = repositorioUri;
}

export function rotuloColecao(colecao: ClasseComum): string {
  return colecao?.label || colecao?.nome_curto || '';
}

// URIs das coleções a que o objeto está ligado hoje.
export async function colecoesDoObjeto(objUri: string): Promise<string[]> {
  if (!objUri) return [];
  type Relacao = { propriedade_abreviada?: string; direcao?: string; valor?: unknown };
  const relacoes = (await pesquisarRelacoes(objUri)) as unknown as Relacao[];
  return relacoes
    .filter(
      (r) =>
        r.propriedade_abreviada === PERTENCE_COLECAO.nome &&
        (!r.direcao || r.direcao === 'direta')
    )
    .map((r) =>
      typeof r.valor === 'string' ? r.valor : (r.valor as { value?: string })?.value
    )
    .filter((uri: string | undefined): uri is string => !!uri);
}

export function classesDasUris(uris: string[]): ClasseComum[] {
  return uris
    .map((uri) => listaColecoes.value.find((c) => c.uri === uri))
    .filter((c): c is ClasseComum => !!c);
}

// Liga e desliga as coleções que mudaram. Devolve false se alguma falhar
// (o aviso de erro já foi mostrado).
export async function sincronizarColecoes(
  id: string,
  originais: string[],
  novas: string[]
): Promise<boolean> {
  const idCurto = textoAposUltimoChar(id, '#');
  const tripla = (uri: string): Tripla => ({
    prefixo: '',
    id: idCurto,
    propriedade: PERTENCE_COLECAO.uri,
    valor: uri,
    complemento: '',
    tipo_recurso: 'uri',
    titulo: '',
    propriedade_abreviada: PERTENCE_COLECAO.nome,
  });
  let ok = true;
  for (const uri of originais.filter((u) => !novas.includes(u))) {
    ok = (await removerRelacao(tripla(uri))) && ok;
  }
  for (const uri of novas.filter((u) => !originais.includes(u))) {
    ok = (await ligarRelacao(tripla(uri))) && ok;
  }
  return ok;
}
