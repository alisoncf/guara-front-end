// Licenças do conteúdo de um repositório (dcterms:license no cadastro).
// A mesma lista que o back-end aceita (LICENCAS, app/blueprints/repositorios.py).
// O código do Guará é AGPL-3.0; isto é só para o acervo.
export interface Licenca {
  uri: string;
  sigla: string;
  resumo: string;
}
export const LICENCAS_CONTEUDO: Licenca[] = [
  {
    uri: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sigla: 'CC0 1.0',
    resumo: 'Domínio público: qualquer uso, sem exigir crédito.',
  },
  {
    uri: 'https://creativecommons.org/licenses/by/4.0/',
    sigla: 'CC BY 4.0',
    resumo: 'Qualquer uso, inclusive comercial, citando a fonte.',
  },
  {
    uri: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sigla: 'CC BY-SA 4.0',
    resumo: 'Qualquer uso citando a fonte; obras derivadas na mesma licença.',
  },
  {
    uri: 'https://creativecommons.org/licenses/by-nc/4.0/',
    sigla: 'CC BY-NC 4.0',
    resumo: 'Uso não comercial, citando a fonte.',
  },
  {
    uri: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    sigla: 'CC BY-NC-SA 4.0',
    resumo: 'Uso não comercial citando a fonte; derivadas na mesma licença.',
  },
  {
    uri: 'https://creativecommons.org/licenses/by-nd/4.0/',
    sigla: 'CC BY-ND 4.0',
    resumo: 'Qualquer uso citando a fonte, sem modificar.',
  },
  {
    uri: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    sigla: 'CC BY-NC-ND 4.0',
    resumo: 'Uso não comercial citando a fonte, sem modificar.',
  },
];

export function licencaDe(uri?: string): Licenca | undefined {
  return uri ? LICENCAS_CONTEUDO.find((l) => l.uri === uri) : undefined;
}
