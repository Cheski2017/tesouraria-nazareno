// Carga única do histórico da planilha + conferência mês a mês. Recusa rodar se já houver lançamentos.
// Uso: node scripts/importar.mjs [--conferir]
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".dev.vars", quiet: true });
const sql = neon(process.env.DATABASE_URL);
const { lancamentos, saldos } = JSON.parse(readFileSync(new URL("./dados/planilha.json", import.meta.url), "utf8"));

const ESSENCIAIS = {
  "Folha Pastoral": 302611, "Aplicação Cooperativa": 5500, "Tarifa Bancária": 4200, "Água": 31000,
  "Energia": 15500, "Monitoramento/Segurança": 13300, "Repasse Associação": 70000, "Oferta Missões": 15000,
};
// [contém, tipo, valor máximo, categoria, prioridade] — a menor prioridade é testada primeiro.
const REGRAS = [
  ["dizimo dos dizimos", "despesa", null, "Repasse Associação", 10],
  ["dep. envelope", "transferencia", null, null, 10],
  ["deposito em dinheiro", "transferencia", null, null, 10],
  ["pgto espectro", "receita", null, "Aluguel Recebido", 20],
  ["salario pastor", "despesa", null, "Folha Pastoral", 20],
  ["pgto pastor", "despesa", null, "Folha Pastoral", 20],
  ["taxa serv", "despesa", 5000, "Tarifa Bancária", 20],
  ["tx. serv", "despesa", 5000, "Tarifa Bancária", 20],
  ["db. cotas", "despesa", 6000, "Aplicação Cooperativa", 20],
  ["municipio", "despesa", null, "Impostos Municipais", 20],
  ["ventilador", "despesa", null, "Aquisição de Bens", 20],
  ["apostila", "despesa", null, "Material de Estudo", 20],
  ["mercado", "despesa", null, "Suprimentos/Alimentação", 30],
  ["cantina", "receita", null, "Cantina", 30],
  ["dizimo", "receita", null, "Dízimo", 50],
  ["oferta", "receita", null, "Oferta", 50],
];

if (!process.argv.includes("--conferir")) {
  const [{ n }] = await sql`select count(*)::int n from lancamentos`;
  if (n) throw new Error(`O banco já tem ${n} lançamentos; carga cancelada.`);
  const categorias = [...new Set(lancamentos.map((l) => l.categoria).filter(Boolean))].map((nome) => ({
    nome, essencial: nome in ESSENCIAIS, valor: ESSENCIAIS[nome] ?? null,
  }));
  const regras = REGRAS.map(([contem, tipo, maximo, categoria, prioridade]) => ({ contem, tipo, maximo, categoria, prioridade }));
  for (const r of regras) {
    if (r.categoria && !categorias.some((c) => c.nome === r.categoria)) throw new Error(`Regra sem categoria: ${r.categoria}`);
  }
  await sql.transaction([
    sql`insert into contas (nome, saldo_inicial) values ('Banco', ${saldos["2025-01"].Banco.abre}), ('Dinheiro', ${saldos["2025-01"].Dinheiro.abre})`,
    sql`insert into categorias (nome, essencial, valor_referencia)
      select nome, essencial, valor from json_to_recordset(${JSON.stringify(categorias)}::json) x(nome text, essencial boolean, valor bigint) order by nome`,
    sql`insert into regras (contem, tipo, valor_maximo, categoria_id, prioridade)
      select x.contem, x.tipo::tipo_lancamento, x.maximo, c.id, x.prioridade
      from json_to_recordset(${JSON.stringify(regras)}::json) x(contem text, tipo text, maximo bigint, categoria text, prioridade int)
      left join categorias c on c.nome = x.categoria`,
    sql`insert into lancamentos (data, tipo, conta_id, conta_destino_id, categoria_id, descricao, valor, origem, ordem)
      select (x.l->>'data')::date, (x.l->>'tipo')::tipo_lancamento, o.id, d.id, c.id, x.l->>'descricao', (x.l->>'valor')::bigint, x.l->>'origem', x.n
      from (select l, n from json_array_elements(${JSON.stringify(lancamentos)}::json) with ordinality t(l, n)) x
      join contas o on o.nome = x.l->>'conta'
      left join contas d on d.nome = x.l->>'destino'
      left join categorias c on c.nome = x.l->>'categoria'`,
    sql`select setval(pg_get_serial_sequence('lancamentos', 'ordem'), (select max(ordem) from lancamentos))`,
  ]);
}

const linhas = await sql`
  with mov as (
    select conta_id, data, case when tipo = 'receita' then valor else -valor end v from lancamentos
    union all select conta_destino_id, data, valor from lancamentos where tipo = 'transferencia'
  )
  select to_char(m, 'YYYY-MM') mes, c.nome conta,
    (c.saldo_inicial + coalesce((select sum(v) from mov where conta_id = c.id and data < m + interval '1 month'), 0))::int saldo
  from generate_series('2025-01-01'::timestamp, '2026-12-01', '1 month') m cross join contas c order by 1, 2`;
let diferencas = 0;
for (const { mes, conta, saldo } of linhas) {
  const dif = saldo - saldos[mes][conta].fecha;
  if (dif) { diferencas++; console.log(`${mes} ${conta}: banco ${saldo / 100} | planilha ${saldos[mes][conta].fecha / 100} | dif ${dif / 100}`); }
}
console.log(`${linhas.length} saldos conferidos, ${diferencas} com diferença.`);
console.table(await sql`select tipo, count(*)::int qtd, sum(valor)::int / 100.0 total from lancamentos group by 1 order by 1`);
