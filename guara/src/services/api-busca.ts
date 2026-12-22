import axios from 'axios';
import apiConfig from 'src/apiConfig';

// Busca em linguagem natural (POST /busca/). A IA só entende a pergunta e
// preenche o formulário das quatro dimensões; quem responde é o acervo.

export type PerguntaBusca = 'oque' | 'quem' | 'onde' | 'quando' | 'listar';
export type DimensaoBusca = 'oque' | 'quem' | 'onde' | 'quando';
export const DIMENSOES_BUSCA: DimensaoBusca[] = ['oque', 'quem', 'onde', 'quando'];

export interface FormularioBusca {
  pergunta: PerguntaBusca;
  oque: string | null;
  quem: string | null;
  onde: string | null;
  quando: string | null;
}

export type TipoRegistroBusca = 'registro' | 'evento' | 'pessoa' | 'lugar' | 'tempo';

export interface RegistroBusca {
  uri: string;
  titulo: string;
  tipo: TipoRegistroBusca;
}

// Recurso da dimensão perguntada (lugar, pessoa ou tempo) e os registros
// ligados a ele.
export interface RespostaDimensao {
  uri: string;
  titulo: string;
  inicio: string | null; // obj:dataInicio do tempo, quando houver
  lat: number | null;
  lon: number | null;
  registros: string[];
}

export interface ResultadoBusca {
  entendi: FormularioBusca;
  origem: 'ia' | 'sem_ia' | 'usuario';
  exibir: 'mapa' | 'linha_do_tempo' | 'cartoes';
  resumo: string;
  respostas: RespostaDimensao[];
  registros: RegistroBusca[];
  // Lugares e tempos dos registros encontrados, em qualquer busca: o
  // mapa e a linha do tempo podem ser abertos mesmo sem a IA.
  lugares: RespostaDimensao[];
  tempos: RespostaDimensao[];
}

export class ErroBusca extends Error {}

// Envie a pergunta, ou o formulário corrigido (aí a IA não é chamada).
export async function buscarNoAcervo(
  repositorioUri: string,
  entrada: { pergunta: string } | { formulario: FormularioBusca }
): Promise<ResultadoBusca> {
  try {
    const response = await axios.post(apiConfig.endpoints.busca, {
      repository: repositorioUri,
      ...entrada,
    });
    return response.data as ResultadoBusca;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 429) {
        throw new ErroBusca(
          'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.'
        );
      }
      const mensagem = error.response?.data?.message;
      throw new ErroBusca(
        typeof mensagem === 'string' && mensagem
          ? mensagem
          : 'Não foi possível buscar agora. Tente de novo em instantes.'
      );
    }
    throw new ErroBusca('Não foi possível buscar agora.');
  }
}

// Lugares e tempos de qualquer lista de objetos (POST /busca/visoes), para
// o mapa e a linha do tempo de Explorar coleções. Não usa IA.
export const MAX_URIS_VISOES = 2000;
export async function buscarVisoes(
  repositorioUri: string,
  uris: string[]
): Promise<{ lugares: RespostaDimensao[]; tempos: RespostaDimensao[] }> {
  try {
    const response = await axios.post(`${apiConfig.endpoints.busca}visoes`, {
      repository: repositorioUri,
      uris: uris.slice(0, MAX_URIS_VISOES),
    });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 429) {
      throw new ErroBusca('Muitas consultas em pouco tempo. Espere um minuto e tente de novo.');
    }
    throw new ErroBusca('Não foi possível carregar o mapa e a linha do tempo agora.');
  }
}
