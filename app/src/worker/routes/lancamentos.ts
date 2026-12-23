import { asc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { id, lancamentoSchema, mes } from "../../shared/schemas";
import { categorias, contas, lancamentos, regras, usuarios } from "../db/schema";
import { naoEncontrado } from "../lib/erros";
import { porNome } from "../lib/ordem";
import { exigirEdicao, exigirTipoPermitido } from "../lib/permissoes";
import { registroHistorico } from "../lib/historico";
import { exigirLancador, validar } from "../middleware";
import type { AppEnv } from "../types";

const param = validar("param", z.object({ id }));

/** Campos que não se aplicam ao tipo são zerados (ex.: despesa que virou transferência). */
const colunas = (l: z.output<typeof lancamentoSchema>) => ({
  data: l.data,
  tipo: l.tipo,
  contaId: l.contaId,
  descricao: l.descricao,
  valor: l.valor,
  categoriaId: l.tipo === "transferencia" ? null : l.categoriaId,
  contaDestinoId: l.tipo === "transferencia" ? l.contaDestinoId : null,
});

export const lancamentosRoutes = new Hono<AppEnv>()
  .get("/", validar("query", z.object({ mes })), async (c) => {
    const inicio = `${c.req.valid("query").mes}-01`;
    const fim = sql`(${inicio}::date + interval '1 month')::date`;
    const db = c.get("db");
    const [lista, saldos, fechados] = await db.batch([
      db
        .select({
          id: lancamentos.id,
          data: lancamentos.data,
          tipo: lancamentos.tipo,
          contaId: lancamentos.contaId,
          contaDestinoId: lancamentos.contaDestinoId,
          categoriaId: lancamentos.categoriaId,
          descricao: lancamentos.descricao,
          valor: lancamentos.valor,
          criadoPor: lancamentos.criadoPor,
          autor: usuarios.nome,
          anexos: sql<{ id: string; nome: string; tipo: string }[]>`(
            select coalesce(json_agg(json_build_object('id', a.id, 'nome', a.nome, 'tipo', a.tipo) order by a.criado_em), '[]'::json)
            from anexos a where a.lancamento_id = "lancamentos"."id")`,
        })
        .from(lancamentos)
        .leftJoin(usuarios, eq(usuarios.id, lancamentos.criadoPor))
        .where(sql`${lancamentos.data} >= ${inicio}::date and ${lancamentos.data} < ${fim}`)
        .orderBy(sql`${lancamentos.data} desc, ${lancamentos.ordem} desc`),
      db.execute<{ id: number; nome: string; anterior: string; atual: string }>(sql`
        with mov as (
          select conta_id, data, case when tipo = 'receita' then valor else -valor end v from lancamentos where data < ${fim}
          union all
          select conta_destino_id, data, valor from lancamentos where tipo = 'transferencia' and data < ${fim}
        )
        select c.id, c.nome,
          c.saldo_inicial + coalesce(sum(m.v) filter (where m.data < ${inicio}::date), 0) anterior,
          c.saldo_inicial + coalesce(sum(m.v), 0) atual
        from contas c left join mov m on m.conta_id = c.id
        group by c.id order by c.id`),
      db.execute<{ mes: string; em: string; por: string | null }>(sql`
        select to_char(f.mes, 'YYYY-MM') mes, f.fechado_em em, u.nome por
        from fechamentos f left join usuarios u on u.id = f.fechado_por
        order by f.mes desc limit 2`),
    ]);
    const [ultimo, anterior] = fechados.rows;
    return c.json({
      lancamentos: lista,
      saldos: saldos.rows.map((s) => ({ ...s, anterior: Number(s.anterior), atual: Number(s.atual) })),
      fechado: !!ultimo && ultimo.mes >= c.req.valid("query").mes,
      ultimoFechamento: ultimo ?? null,
      fechamentoAnterior: anterior?.mes ?? null,
    });
  })

  /** Tudo que o formulário precisa, incluindo a categoria usada por último em cada descrição. */
  .get("/apoio", async (c) => {
    const db = c.get("db");
    const [listaContas, listaCategorias, listaRegras, usadas] = await db.batch([
      db.select({ id: contas.id, nome: contas.nome }).from(contas).orderBy(asc(contas.id)),
      db.select({ id: categorias.id, nome: categorias.nome, ativo: categorias.ativo }).from(categorias),
      db.select().from(regras).orderBy(asc(regras.prioridade), asc(regras.id)),
      db.execute<{ descricao: string; tipo: string; categoriaId: number }>(sql`
        select distinct on (upper(descricao), tipo) descricao, tipo, categoria_id "categoriaId"
        from lancamentos where tipo <> 'transferencia'
        order by upper(descricao), tipo, data desc, ordem desc`),
    ]);
    return c.json({ contas: listaContas, categorias: listaCategorias.sort(porNome), regras: listaRegras, usadas: usadas.rows });
  })

  .post("/", exigirLancador, validar("json", lancamentoSchema), async (c) => {
    const db = c.get("db");
    const eu = c.get("usuario");
    exigirTipoPermitido(eu, c.req.valid("json").tipo);
    const novo = { id: crypto.randomUUID(), ...colunas(c.req.valid("json")) };
    await db.batch([
      db.insert(lancamentos).values({ ...novo, criadoPor: eu.id }),
      registroHistorico(db, { usuarioId: eu.id, acao: "criar", entidade: "lancamentos", entidadeId: novo.id, depois: novo }),
    ]);
    return c.json({ id: novo.id }, 201);
  })

  .put("/:id", exigirLancador, param, validar("json", lancamentoSchema), async (c) => {
    const { id: alvo } = c.req.valid("param");
    const db = c.get("db");
    const [antes] = await db.select().from(lancamentos).where(eq(lancamentos.id, alvo));
    if (!antes) throw naoEncontrado("Lançamento");
    exigirEdicao(c.get("usuario"), antes);
    exigirTipoPermitido(c.get("usuario"), c.req.valid("json").tipo);
    const depois = colunas(c.req.valid("json"));
    await db.batch([
      db.update(lancamentos).set(depois).where(eq(lancamentos.id, alvo)),
      registroHistorico(db, { usuarioId: c.get("usuario").id, acao: "editar", entidade: "lancamentos", entidadeId: alvo, antes, depois }),
    ]);
    return c.json({ ok: true });
  })

  .delete("/:id", exigirLancador, param, async (c) => {
    const { id: alvo } = c.req.valid("param");
    const db = c.get("db");
    const [antes] = await db.select().from(lancamentos).where(eq(lancamentos.id, alvo));
    if (!antes) throw naoEncontrado("Lançamento");
    exigirEdicao(c.get("usuario"), antes);
    await db.batch([
      db.delete(lancamentos).where(eq(lancamentos.id, alvo)),
      registroHistorico(db, { usuarioId: c.get("usuario").id, acao: "excluir", entidade: "lancamentos", entidadeId: alvo, antes }),
    ]);
    return c.json({ ok: true });
  });
