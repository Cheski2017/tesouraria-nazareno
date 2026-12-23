import { asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { categorias, contas, lancamentos } from "../db/schema";
import type { AppEnv } from "../types";

type Matriz = Record<string, Record<string, number>>;

const somar = (o: Record<string, number>, k: string, v: number) => {
  o[k] = (o[k] ?? 0) + v;
};
const emReais = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / 100]));
const matrizEmReais = (m: Matriz) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, emReais(v)]));

/** "2025-01" → "01/2025", o formato de mês que o dashboard usa. */
const mesBR = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Todos os meses de `de` até `ate`, inclusive os sem lançamento. */
function mesesEntre(de: string, ate: string) {
  const n = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1;
  return Array.from({ length: n(ate) - n(de) + 1 }, (_, i) => {
    const m = n(de) + i;
    return `${String((m % 12) + 1).padStart(2, "0")}/${Math.floor(m / 12)}`;
  });
}

/**
 * Dados do dashboard (public/dashboard.html), já somados por mês e categoria, em reais.
 * Transferência não entra nos totais: vira duas linhas em `transacoes` (sai de uma conta, entra na outra).
 */
export const painelRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const db = c.get("db");
  const destino = alias(contas, "destino");
  const [linhas, listaContas, essenciais] = await db.batch([
    db
      .select({
        data: lancamentos.data,
        tipo: lancamentos.tipo,
        descricao: lancamentos.descricao,
        valor: lancamentos.valor,
        categoria: sql<string | null>`${categorias.nome}`.as("categoria"),
        conta: sql<string>`${contas.nome}`.as("conta"),
        destino: sql<string | null>`${destino.nome}`.as("conta_destino"),
      })
      .from(lancamentos)
      .innerJoin(contas, eq(contas.id, lancamentos.contaId))
      .leftJoin(destino, eq(destino.id, lancamentos.contaDestinoId))
      .leftJoin(categorias, eq(categorias.id, lancamentos.categoriaId))
      .orderBy(asc(lancamentos.data), asc(lancamentos.ordem)),
    db.select({ nome: contas.nome, saldoInicial: contas.saldoInicial }).from(contas),
    db
      .select({ cat: categorias.nome, valor: categorias.valorReferencia })
      .from(categorias)
      .where(sql`${categorias.essencial} and ${categorias.ativo} and ${categorias.valorReferencia} is not null`)
      .orderBy(sql`${categorias.valorReferencia} desc`),
  ]);

  const meses = linhas.length ? mesesEntre("2025-01", linhas[linhas.length - 1].data) : [];
  const zerado = () => Object.fromEntries(meses.map((m) => [m, 0]));
  const receitas: Matriz = {};
  const despesas: Matriz = {};
  const totalReceitas: Record<string, number> = zerado();
  const totalDespesas: Record<string, number> = zerado();
  const transacoes: unknown[] = [];

  for (const l of linhas) {
    const mesAno = mesBR(l.data);
    const base = { data: l.data.split("-").reverse().join("/"), descricao: l.descricao, mesAno };
    const valor = l.valor / 100;
    if (l.tipo === "transferencia") {
      const t = { ...base, categoria: "Transferência entre contas", transferencia: true };
      transacoes.push({ ...t, conta: l.conta, entrada: 0, saida: valor }, { ...t, conta: l.destino, entrada: valor, saida: 0 });
      continue;
    }
    const receita = l.tipo === "receita";
    const categoria = l.categoria!;
    somar((receita ? receitas : despesas)[categoria] ??= {}, mesAno, l.valor);
    somar(receita ? totalReceitas : totalDespesas, mesAno, l.valor);
    transacoes.push({ ...base, categoria, conta: l.conta, entrada: receita ? valor : 0, saida: receita ? 0 : valor });
  }

  const saldosIniciais = emReais(Object.fromEntries(listaContas.map((x) => [x.nome, x.saldoInicial])));
  return c.json({
    meses,
    receitas: matrizEmReais(receitas),
    despesas: matrizEmReais(despesas),
    totalReceitas: emReais(totalReceitas),
    totalDespesas: emReais(totalDespesas),
    saldoInicial: listaContas.reduce((s, x) => s + x.saldoInicial, 0) / 100,
    saldosIniciais,
    custosEssenciais: essenciais.map((e) => ({ cat: e.cat, valor: e.valor! / 100 })),
    transacoes,
  });
});
