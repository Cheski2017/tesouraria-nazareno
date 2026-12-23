import type { UsuarioSessao } from "../types";
import { ErroApi } from "./erros";

type Alvo = { tipo: string; criadoPor: string | null };

/** Receitas e transferências são só do administrador. */
export function exigirTipoPermitido(eu: UsuarioSessao, tipo: string) {
  if (eu.perfil !== "admin" && tipo !== "despesa") throw new ErroApi(403, "Seu acesso permite lançar só despesas.");
}

/** Quem lança despesas só mexe nas que ele mesmo lançou. */
export function exigirEdicao(eu: UsuarioSessao, l: Alvo) {
  if (eu.perfil !== "admin" && (l.tipo !== "despesa" || l.criadoPor !== eu.id)) {
    throw new ErroApi(403, "Você só pode alterar as despesas que lançou.");
  }
}
