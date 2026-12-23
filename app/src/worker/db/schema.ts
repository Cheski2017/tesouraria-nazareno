import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const criadoEm = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const atualizadoEm = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
/** Dinheiro sempre em centavos inteiros, para não haver erro de arredondamento. */
const centavos = () => bigint({ mode: "number" });
const bytea = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });

/* ───────────────────────── Acesso ───────────────────────── */

export const perfilUsuario = pgEnum("perfil_usuario", ["admin", "tesoureiro", "consulta"]);

export const usuarios = pgTable(
  "usuarios",
  {
    id: uuid().primaryKey().defaultRandom(),
    nome: text().notNull(),
    login: text().notNull(),
    senhaHash: text().notNull(),
    perfil: perfilUsuario().notNull().default("consulta"),
    ativo: boolean().notNull().default(true),
    /** Senha definida pelo administrador: a pessoa precisa criar a dela antes de usar o sistema. */
    trocarSenha: boolean().notNull().default(false),
    tentativasFalhas: integer().notNull().default(0),
    bloqueadoAte: timestamp({ withTimezone: true }),
    ultimoAcesso: timestamp({ withTimezone: true }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex("usuarios_login_uq").on(sql`lower(${t.login})`)],
);

/** O id é o SHA-256 (hex) do token guardado no cookie; o token em si nunca é gravado. */
export const sessoes = pgTable(
  "sessoes",
  {
    id: text().primaryKey(),
    usuarioId: uuid()
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    expiraEm: timestamp({ withTimezone: true }).notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [index("sessoes_usuario_idx").on(t.usuarioId), index("sessoes_expira_idx").on(t.expiraEm)],
);

/* ───────────────────────── Cadastros ───────────────────────── */

export const contas = pgTable("contas", {
  id: serial().primaryKey(),
  nome: text().notNull().unique(),
  /** Saldo antes do primeiro lançamento (jan/2025). */
  saldoInicial: centavos().notNull().default(0),
});

export const tipoLancamento = pgEnum("tipo_lancamento", ["receita", "despesa", "transferencia"]);

export const categorias = pgTable("categorias", {
  id: serial().primaryKey(),
  nome: text().notNull().unique(),
  essencial: boolean().notNull().default(false),
  valorReferencia: centavos(),
  ativo: boolean().notNull().default(true),
});

/** Sugestão de categoria: se a descrição contém o texto (e o valor cabe no limite), sugere. */
export const regras = pgTable("regras", {
  id: serial().primaryKey(),
  contem: text().notNull(),
  tipo: tipoLancamento().notNull(),
  valorMaximo: centavos(),
  categoriaId: integer().references(() => categorias.id),
  prioridade: integer().notNull().default(100),
});

/* ───────────────────────── Movimento ───────────────────────── */

export const lancamentos = pgTable(
  "lancamentos",
  {
    id: uuid().primaryKey().defaultRandom(),
    data: date().notNull(),
    tipo: tipoLancamento().notNull(),
    /** Na transferência, é a conta de onde o dinheiro sai. */
    contaId: integer()
      .notNull()
      .references(() => contas.id),
    contaDestinoId: integer().references(() => contas.id),
    categoriaId: integer().references(() => categorias.id),
    descricao: text().notNull(),
    valor: centavos().notNull(),
    /** Aba e linha da planilha, só nos lançamentos importados. */
    origem: text().unique(),
    /** Desempata lançamentos do mesmo dia na ordem em que foram digitados. */
    ordem: bigserial({ mode: "number" }).notNull(),
    criadoPor: uuid().references(() => usuarios.id),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    index("lancamentos_data_idx").on(t.data),
    index("lancamentos_categoria_idx").on(t.categoriaId),
    check("lancamentos_valor_ck", sql`${t.valor} > 0`),
    check(
      "lancamentos_tipo_ck",
      sql`(${t.tipo} = 'transferencia' and ${t.contaDestinoId} is not null and ${t.contaDestinoId} <> ${t.contaId} and ${t.categoriaId} is null)
        or (${t.tipo} <> 'transferencia' and ${t.contaDestinoId} is null and ${t.categoriaId} is not null)`,
    ),
  ],
);

/** Comprovantes (foto ou PDF), guardados no próprio banco. */
export const anexos = pgTable(
  "anexos",
  {
    id: uuid().primaryKey().defaultRandom(),
    lancamentoId: uuid()
      .notNull()
      .references(() => lancamentos.id, { onDelete: "cascade" }),
    nome: text().notNull(),
    tipo: text().notNull(),
    tamanho: integer().notNull(),
    conteudo: bytea().notNull(),
    criadoPor: uuid().references(() => usuarios.id),
    criadoEm: criadoEm(),
  },
  (t) => [index("anexos_lancamento_idx").on(t.lancamentoId)],
);

/** O último mês fechado trava ele e todos os anteriores (gatilho em 0002_trava_mes_fechado.sql). */
export const fechamentos = pgTable("fechamentos", {
  /** Primeiro dia do mês. */
  mes: date().primaryKey(),
  saldoBanco: centavos().notNull(),
  saldoDinheiro: centavos().notNull(),
  fechadoPor: uuid().references(() => usuarios.id),
  fechadoEm: criadoEm(),
});

export const historico = pgTable(
  "historico",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    usuarioId: uuid().references(() => usuarios.id),
    acao: text().notNull(),
    entidade: text().notNull(),
    entidadeId: text().notNull(),
    antes: jsonb(),
    depois: jsonb(),
    criadoEm: criadoEm(),
  },
  (t) => [index("historico_entidade_idx").on(t.entidade, t.entidadeId)],
);
