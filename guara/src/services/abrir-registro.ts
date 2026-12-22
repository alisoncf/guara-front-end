import { Notify } from 'quasar';
import { useDadosObjetoFisico } from 'src/stores/objeto-fisico';
import {
  DimMapping,
  mostrarPopUpObjetoDim,
  mostrarPopUpObjetoFis,
  ObjetoDimensional,
  ObjetoFisico,
  somenteLeituraObjeto,
} from 'src/pages/objetos/manter-objeto';
import { RegistroBusca } from 'src/services/api-busca';
import { pesquisarObjetosFisicos } from 'src/services/objeto-fisico-api';
import { pesquisarObjetosDim } from 'src/services/api-objeto-dim';

// A busca devolve só URI, título e tipo de cada registro: procura o objeto
// completo pelo título e abre o diálogo dele só para leitura. Os diálogos
// ficam em Explorar coleções. Devolve false (com aviso) se não achar.
export async function abrirRegistro(
  registro: RegistroBusca,
  repositorioUri: string
): Promise<boolean> {
  const store = useDadosObjetoFisico();
  if (registro.tipo === 'registro') {
    const lista = await pesquisarObjetosFisicos(
      { descricao: registro.titulo } as ObjetoFisico,
      repositorioUri
    );
    const objeto = lista.find((o) => o.obj === registro.uri);
    if (objeto) {
      store.setObjeto(objeto);
      somenteLeituraObjeto.value = true;
      mostrarPopUpObjetoFis.value = true;
      return true;
    }
  } else {
    const lista = await pesquisarObjetosDim({
      descricao: registro.titulo,
      tipo: DimMapping(registro.tipo),
    } as ObjetoDimensional);
    const objeto = lista.find((o) => o.obj === registro.uri);
    if (objeto) {
      store.setObjetoDim(objeto);
      store.setObjeto(objeto as unknown as ObjetoFisico);
      somenteLeituraObjeto.value = true;
      mostrarPopUpObjetoDim.value = true;
      return true;
    }
  }
  Notify.create({
    type: 'warning',
    message: `Não consegui abrir "${registro.titulo}".`,
    position: 'top',
  });
  return false;
}
