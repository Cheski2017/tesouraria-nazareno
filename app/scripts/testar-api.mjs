// Teste de ponta a ponta contra o servidor local. Só roda no banco dev (sem usuários reais).
// Uso: npm run dev -- --port 5190  e, em outro terminal,  node scripts/testar-api.mjs
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".dev.vars", quiet: true });
if (!process.env.DATABASE_URL.includes("ep-fancy-waterfall")) throw new Error("Este teste só roda no banco dev.");
const sql = neon(process.env.DATABASE_URL);
const base = process.env.BASE ?? "http://localhost:5190";
const senha = randomBytes(12).toString("hex");
let falhas = 0;
const ok = (nome, cond, extra = "") => { if (!cond) falhas++; console.log(`${cond ? "ok   " : "FALHA"} ${nome} ${cond ? "" : JSON.stringify(extra)}`); };

function cliente() {
  let cookie = "";
  return async (caminho, method = "GET", body) => {
    const r = await fetch(`${base}/api${caminho}`, {
      method, body: body && JSON.stringify(body),
      headers: { Origin: base, ...(cookie && { Cookie: cookie }), ...(body && { "Content-Type": "application/json" }) },
    });
    const c = r.headers.get("set-cookie"); if (c) cookie = c.split(";")[0];
    return { s: r.status, d: await r.json().catch(() => null) };
  };
}

await sql`delete from fechamentos`;
await sql`delete from historico`;
await sql`delete from lancamentos where origem is null`;
await sql`delete from usuarios`;

const adm = cliente(), tes = cliente(), con = cliente(), anon = cliente();
ok("sem login é barrado", (await anon("/lancamentos?mes=2026-12")).s === 401);
ok("setup com token errado", (await adm("/auth/setup", "POST", { token: "x", nome: "Teste", login: "teste.admin", senha })).s === 403);
ok("setup", (await adm("/auth/setup", "POST", { token: process.env.SETUP_TOKEN, nome: "Teste Admin", login: "Teste.Admin", senha })).s === 200);
ok("setup só uma vez", (await anon("/auth/setup", "POST", { token: process.env.SETUP_TOKEN, nome: "B", login: "outro", senha })).s === 409);
ok("cria tesoureiro", (await adm("/usuarios", "POST", { nome: "Teste Tes", login: "teste.tes", perfil: "tesoureiro", senha })).s === 201);
ok("cria consulta", (await adm("/usuarios", "POST", { nome: "Teste Con", login: "teste.con", perfil: "consulta", senha })).s === 201);
ok("senha errada", (await tes("/auth/login", "POST", { login: "teste.tes", senha: "errada" })).s === 401);
ok("login", (await tes("/auth/login", "POST", { login: "teste.tes", senha })).s === 200);
await con("/auth/login", "POST", { login: "teste.con", senha });
ok("tesoureiro não gerencia usuários", (await tes("/usuarios")).s === 403);

const mes = async () => (await tes("/lancamentos?mes=2026-12")).d;
const saldo = (m, nome) => m.saldos.find((s) => s.nome === nome).atual;
const { d: ap } = await tes("/lancamentos/apoio");
const conta = (n) => ap.contas.find((c) => c.nome === n).id, cat = (n) => ap.categorias.find((c) => c.nome === n).id;
const m0 = await mes();
// Os saldos esperados saem do próprio banco: o repositório é público e não pode ter valores reais.
const banco0 = saldo(m0, "Banco"), dinheiro0 = saldo(m0, "Dinheiro");
const [{ total }] = await sql`
  select ((select sum(saldo_inicial) from contas) + sum(case tipo when 'receita' then valor when 'despesa' then -valor else 0 end))::int total
  from lancamentos where data < '2027-01-01'`;
ok("dezembro importado", m0.lancamentos.length > 0 && banco0 + dinheiro0 === total);

const rec = { tipo: "receita", data: "2026-12-23", contaId: conta("Banco"), categoriaId: cat("Dízimo"), descricao: "TESTE DIZIMO", valor: 10050 };
const { s, d } = await tes("/lancamentos", "POST", rec);
ok("lança receita", s === 201, d);
ok("saldo sobe", saldo(await mes(), "Banco") === banco0 + 10050);
ok("edita para despesa", (await tes(`/lancamentos/${d.id}`, "PUT", { ...rec, tipo: "despesa", valor: 5000 })).s === 200);
ok("saldo desce", saldo(await mes(), "Banco") === banco0 - 5000);
ok("vira transferência", (await tes(`/lancamentos/${d.id}`, "PUT", { ...rec, tipo: "transferencia", contaId: conta("Dinheiro"), contaDestinoId: conta("Banco"), valor: 20000 })).s === 200);
const m1 = await mes();
ok("transferência move entre contas", saldo(m1, "Banco") === banco0 + 20000 && saldo(m1, "Dinheiro") === dinheiro0 - 20000);
ok("transferência não tem categoria", m1.lancamentos.find((l) => l.id === d.id).categoriaId === null);
for (const [nome, muda] of [["valor zero", { valor: 0 }], ["valor quebrado", { valor: 1.5 }], ["sem descrição", { descricao: " " }], ["data inválida", { data: "2026-02-30" }], ["data antes de 2025", { data: "2024-12-31" }], ["categoria inexistente", { categoriaId: 99999 }]])
  ok(`recusa ${nome}`, (await tes("/lancamentos", "POST", { ...rec, ...muda })).s === 400);
ok("recusa mesma conta", (await tes("/lancamentos", "POST", { ...rec, tipo: "transferencia", contaDestinoId: rec.contaId })).s === 400);
ok("consulta vê", (await con("/lancamentos?mes=2026-12")).s === 200);
ok("consulta não lança", (await con("/lancamentos", "POST", rec)).s === 403);
ok("consulta não exclui", (await con(`/lancamentos/${d.id}`, "DELETE")).s === 403);

const cabe = (await sql`select id from lancamentos where data = '2026-11-01' limit 1`)[0].id;
await sql`insert into fechamentos (mes, saldo_banco, saldo_dinheiro) values ('2026-11-01', 0, 0)`;
ok("mês fechado não aceita novo", (await tes("/lancamentos", "POST", { ...rec, data: "2026-11-30" })).s === 409);
ok("mês anterior ao fechado também não", (await tes("/lancamentos", "POST", { ...rec, data: "2026-03-10" })).s === 409);
ok("mês fechado não exclui", (await tes(`/lancamentos/${cabe}`, "DELETE")).s === 409);
ok("não move para mês fechado", (await tes(`/lancamentos/${d.id}`, "PUT", { ...rec, data: "2026-11-30" })).s === 409);
ok("mês seguinte continua aberto", (await tes("/lancamentos?mes=2026-12")).d.fechado === false && (await tes("/lancamentos?mes=2026-11")).d.fechado === true);
await sql`delete from fechamentos`;

ok("exclui", (await tes(`/lancamentos/${d.id}`, "DELETE")).s === 200);
const m2 = await mes();
ok("saldo volta ao original", saldo(m2, "Banco") === banco0 && saldo(m2, "Dinheiro") === dinheiro0);
const h = await sql`select acao from historico where entidade = 'lancamentos' order by id`;
ok("histórico só do que foi gravado", h.map((x) => x.acao).join() === "criar,editar,editar,excluir", h);
await adm("/usuarios/" + (await adm("/usuarios")).d.find((u) => u.login === "teste.con").id, "PUT", { nome: "Teste Con", perfil: "consulta", ativo: false });
ok("usuário inativado perde a sessão", (await con("/lancamentos?mes=2026-12")).s === 401);
if (process.argv[2]) writeFileSync(process.argv[2], senha);
console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo.");
process.exitCode = falhas ? 1 : 0;
