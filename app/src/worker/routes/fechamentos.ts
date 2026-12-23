import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { fechamentoSchema, mes } from "../../shared/schemas";
import { ErroApi } from "../lib/erros";
import { exigirAdmin, validar } from "../middleware";
import type { AppEnv } from "../types";

const param = validar("param", z.object({ mes }));

/** Mês atual no horário de Brasília, "AAAA-MM". */
const mesAtual = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);

/** O último mês fechado trava ele e os anteriores (gatilho impedir_mes_fechado). */
export const fechamentosRoutes = new Hono<AppEnv>()
  .use(exigirAdmin)

  /** Fecha o mês com os saldos que o administrador conferiu na tela; se algo mudou nesse meio-tempo, recusa. */
  .post("/:mes", param, validar("json", fechamentoSchema), async (c) => {
    const { mes: alvo } = c.req.valid("param");
    const { saldoBanco, saldoDinheiro } = c.req.valid("json");
    if (alvo > mesAtual()) throw new ErroApi(400, "Este mês ainda não começou.");
    const db = c.get("db");
    const inicio = `${alvo}-01`;
    const [, res] = await db.batch([
      // Espera gravações em andamento e segura as novas até o fechamento valer.
      db.execute(sql`lock table lancamentos in share mode`),
      db.execute<{ mes: string }>(sql`
        with mov as (
          select conta_id, case when tipo = 'receita' then valor else -valor end v
          from lancamentos where data < ${inicio}::date + interval '1 month'
          union all
          select conta_destino_id, valor from lancamentos
          where tipo = 'transferencia' and data < ${inicio}::date + interval '1 month'
        ), saldos as (
          select c.nome, c.saldo_inicial + coalesce((select sum(v) from mov where conta_id = c.id), 0) valor from contas c
        ), novo as (
          insert into fechamentos (mes, saldo_banco, saldo_dinheiro, fechado_por)
          select ${inicio}::date, ${saldoBanco}::bigint, ${saldoDinheiro}::bigint, ${c.get("usuario").id}::uuid
          where (select valor from saldos where nome = 'Banco') = ${saldoBanco}::bigint
            and (select valor from saldos where nome = 'Dinheiro') = ${saldoDinheiro}::bigint
            and not exists (select 1 from fechamentos where mes >= ${inicio}::date)
          returning *
        ), registro as (
          insert into historico (usuario_id, acao, entidade, entidade_id, depois)
          select fechado_por, 'fechar_mes', 'fechamentos', ${alvo}::text, to_jsonb(novo) from novo
        )
        select mes::text from novo`),
    ]);
    if (!res.rows.length) {
      throw new ErroApi(409, "O mês já foi fechado ou os saldos mudaram. Atualize a página e confira de novo.");
    }
    return c.json({ ok: true }, 201);
  })

  /** Só o último mês fechado pode ser reaberto. */
  .delete("/:mes", param, async (c) => {
    const { mes: alvo } = c.req.valid("param");
    const res = await c.get("db").execute<{ mes: string }>(sql`
      with antigo as (
        delete from fechamentos where mes = ${`${alvo}-01`}::date and mes = (select max(mes) from fechamentos) returning *
      ), registro as (
        insert into historico (usuario_id, acao, entidade, entidade_id, antes)
        select ${c.get("usuario").id}::uuid, 'reabrir_mes', 'fechamentos', ${alvo}::text, to_jsonb(antigo) from antigo
      )
      select mes::text from antigo`);
    if (!res.rows.length) throw new ErroApi(409, "Só o último mês fechado pode ser reaberto. Atualize a página.");
    return c.json({ ok: true });
  });
