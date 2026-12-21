// Tipos e regras do vocabulário ("Outros dados"). Os campos vêm da API
// (GET /vocabulario, ver services/api-vocabulario.ts): cada tipo de objeto
// tem um perfil com seus campos, e um subtipo herda os campos dos tipos
// acima dele. Este arquivo não sabe quais campos existem.

export type TipoDadoCampo = 'texto' | 'numero' | 'data' | 'duracao';

export interface CampoVocabulario {
  // URI da propriedade gravada no objeto: é a chave em objeto.vocabulario.
  uri: string;
  // URI do campo no perfil (sh:PropertyShape).
  campo: string;
  rotulo: string;
  ajuda: string;
  tipoDado: TipoDadoCampo;
  multilinha: boolean;
  ordem: number | null;
  situacao: 'ativo' | 'inativo' | string;
  // Tipo de onde o campo veio (o próprio ou um tipo acima dele).
  tipoOrigem?: string;
}

export interface PerfilVocabulario {
  perfil: string;
  tipo: string;
  rotulo: string;
  // Tipos acima deste, do mais geral ao mais próximo.
  herdaDe: string[];
  situacao: string;
  campos: CampoVocabulario[];
}

// Campos do formulário de um objeto com estes tipos (URIs): os dos tipos
// mais gerais primeiro, depois os do próprio tipo; uma propriedade que
// aparece em mais de um perfil entra uma vez. Mesma regra do back-end
// (GET /vocabulario?tipos=).
export function camposParaTipos(
  perfis: PerfilVocabulario[],
  tipos: string[]
): CampoVocabulario[] {
  const resultado: CampoVocabulario[] = [];
  const vistos = new Set<string>();
  for (const tipo of tipos) {
    const perfil = perfis.find((p) => p.tipo === tipo);
    const cadeia = [...(perfil?.herdaDe || []), tipo];
    for (const t of cadeia) {
      for (const p of perfis.filter((x) => x.tipo === t)) {
        for (const campo of p.campos) {
          if (vistos.has(campo.uri)) continue;
          vistos.add(campo.uri);
          resultado.push({ ...campo, tipoOrigem: t });
        }
      }
    }
  }
  return resultado;
}

// Datas aceitam ano, ano e mês ou data completa (o back-end grava como
// xsd:gYear, xsd:gYearMonth ou xsd:date).
const RE_DATA = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const RE_NUMERO = /^-?\d+(\.\d+)?$/;
const RE_DURACAO = /^\d{1,3}:[0-5]\d:[0-5]\d$/;

export const DICA_DATA = 'Ano (1932), mês (1932-05) ou data (1932-05-14)';

// Mensagem de erro do valor, ou '' se estiver certo (vazio é sempre certo:
// apaga o valor).
export function validarValor(tipoDado: TipoDadoCampo, valor: string): string {
  const texto = (valor || '').trim();
  if (!texto) return '';
  if (tipoDado === 'data' && !RE_DATA.test(texto)) {
    return 'Use AAAA, AAAA-MM ou AAAA-MM-DD';
  }
  if (tipoDado === 'numero' && !RE_NUMERO.test(texto)) {
    return 'Use só números, com ponto para decimais';
  }
  if (tipoDado === 'duracao' && !RE_DURACAO.test(texto)) {
    return 'Use horas:minutos:segundos (01:20:00)';
  }
  return '';
}

export function dicaDoTipo(tipoDado: TipoDadoCampo): string {
  if (tipoDado === 'data') return DICA_DATA;
  if (tipoDado === 'duracao') return 'Horas:minutos:segundos (01:20:00)';
  if (tipoDado === 'numero') return 'Número, com ponto para decimais';
  return '';
}

// Só os valores dos campos que valem para o objeto, para o back-end não
// recusar a gravação por um campo de um tipo que foi desmarcado.
export function valoresParaEnviar(
  valores: Record<string, string> | undefined,
  campos: CampoVocabulario[]
): Record<string, string> {
  const resultado: Record<string, string> = {};
  for (const campo of campos) {
    resultado[campo.uri] = (valores?.[campo.uri] ?? '').trim();
  }
  return resultado;
}
