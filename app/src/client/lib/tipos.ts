export type Perfil = "admin" | "tesoureiro" | "consulta";
export type Usuario = { id: string; nome: string; login: string; perfil: Perfil; trocarSenha: boolean };
export type UsuarioLista = Omit<Usuario, "trocarSenha"> & { ativo: boolean; ultimoAcesso: string | null; criadoEm: string };

export const rotuloPerfil: Record<Perfil, string> = {
  admin: "Administrador",
  tesoureiro: "Lança despesas",
  consulta: "Só consulta",
};

export type Tipo = "receita" | "despesa" | "transferencia";
export type Item = { id: number; nome: string };
export type Anexo = { id: string; nome: string; tipo: string };
export type Lancamento = {
  id: string;
  data: string;
  tipo: Tipo;
  contaId: number;
  contaDestinoId: number | null;
  categoriaId: number | null;
  descricao: string;
  valor: number;
  criadoPor: string | null;
  autor: string | null;
  anexos: Anexo[];
};
export type Mes = {
  lancamentos: Lancamento[];
  saldos: { id: number; nome: string; anterior: number; atual: number }[];
  fechado: boolean;
  ultimoFechamento: { mes: string; em: string; por: string | null } | null;
  /** Mês do fechamento antes do último: até onde continua travado se o último for reaberto. */
  fechamentoAnterior: string | null;
};
export type CategoriaLista = Item & {
  essencial: boolean;
  valorReferencia: number | null;
  ativo: boolean;
  receitas: number;
  despesas: number;
};
export type Regra = { contem: string; tipo: Tipo; valorMaximo: number | null; categoriaId: number | null };
export type Apoio = {
  contas: Item[];
  categorias: (Item & { ativo: boolean })[];
  regras: Regra[];
  usadas: { descricao: string; tipo: Tipo; categoriaId: number }[];
};
