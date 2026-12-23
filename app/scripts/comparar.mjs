// Compara scripts/dados/planilha.json com o banco e, com --importar, grava só o que falta.
// Uso: node scripts/comparar.mjs [.dev.vars] [--importar]
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { parse } from "dotenv";

const sql = neon(parse(readFileSync(process.argv[2] ?? ".dev.vars")).DATABASE_URL);
const { lancamentos, saldos } = JSON.parse(readFileSync(new URL("./dados/planilha.json", import.meta.url), "utf8"));
const banco = await sql`
  select l.id, l.data::text, l.tipo, o.nome conta, d.nome destino, c.nome categoria, l.descricao, l.valor::int valor, l.origem, l.criado_por is not null pelo_site
  from lancamentos l join contas o on o.id = l.conta_id left join contas d on d.id = l.conta_destino_id left join categorias c on c.id = l.categoria_id`;
const chave = (l) => [l.data, l.tipo, l.conta, l.destino ?? "", l.descricao.replace(/\s+/g, " ").trim().toUpperCase(), l.valor].join("|");
const resta = Map.groupBy(banco, chave);
const faltam = lancamentos.filter((l) => !resta.get(chave(l))?.shift());
const sobram = [...resta.values()].flat();
const mostrar = (t, xs) => { console.log(`\n${t}: ${xs.length}`); for (const l of xs) console.log(" ", l.data, l.tipo, l.conta, (l.valor / 100).toFixed(2), l.descricao, `[${l.categoria ?? "-"}]`, l.pelo_site ? "(lançado no site)" : l.origem ?? ""); };
console.log(`planilha ${lancamentos.length}, banco ${banco.length}`);
mostrar("Só na planilha", faltam);
mostrar("Só no banco", sobram);
console.log("\nfecha dez/2026 na planilha:", saldos["2026-12"].Banco.fecha / 100, saldos["2026-12"].Dinheiro.fecha / 100);
console.log("meses já fechados no sistema:", (await sql`select mes::text from fechamentos`).map((f) => f.mes).join() || "nenhum");

if (process.argv.includes("--importar") && faltam.length) {
  const conhecidas = new Set((await sql`select nome from categorias`).map((c) => c.nome));
  const semCategoria = faltam.filter((l) => l.categoria && !conhecidas.has(l.categoria));
  if (semCategoria.length) throw new Error(`Categoria inexistente: ${semCategoria.map((l) => l.categoria).join()}`);
  // `not exists` evita duplicar se rodar duas vezes ao mesmo tempo.
  const [, novos] = await sql.transaction([
    sql`lock table lancamentos in share row exclusive mode`,
    sql`with novos as (
        insert into lancamentos (data, tipo, conta_id, conta_destino_id, categoria_id, descricao, valor, origem)
        select x.data, x.tipo::tipo_lancamento, o.id, d.id, c.id, x.descricao, x.valor, x.origem
        from json_to_recordset(${JSON.stringify(faltam)}::json)
          x(data date, tipo text, conta text, destino text, categoria text, descricao text, valor bigint, origem text)
        join contas o on o.nome = x.conta
        left join contas d on d.nome = x.destino
        left join categorias c on c.nome = x.categoria
        where not exists (select 1 from lancamentos l where l.origem = x.origem)
        order by x.data
        returning *
      ), registro as (
        insert into historico (acao, entidade, entidade_id, depois) select 'importar', 'lancamentos', id::text, to_jsonb(novos) from novos
      ) select id from novos`,
  ]);
  console.log(`\n${novos.length} de ${faltam.length} lançamentos importados.`);
}
