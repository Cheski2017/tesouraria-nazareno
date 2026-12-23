import type { Db } from "../db/client";
import { historico } from "../db/schema";

type Registro = {
  usuarioId: string | null;
  acao: string;
  entidade: string;
  entidadeId: string;
  antes?: unknown;
  depois?: unknown;
};

/** Query de histórico para incluir num db.batch() junto com a alteração. */
export function registroHistorico(db: Db, r: Registro) {
  return db.insert(historico).values({ ...r, antes: r.antes ?? null, depois: r.depois ?? null });
}
