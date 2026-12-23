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
  const chamar = async (caminho, method = "GET", body) => {
    const r = await fetch(`${base}/api${caminho}`, {
      method, body: body && JSON.stringify(body),
      headers: { Origin: base, ...(cookie && { Cookie: cookie }), ...(body && { "Content-Type": "application/json" }) },
    });
    const c = r.headers.get("set-cookie"); if (c) cookie = c.split(";")[0];
    return { s: r.status, d: await r.json().catch(() => null) };
  };
  chamar.bruto = (caminho, { headers, ...o } = {}) => fetch(`${base}/api${caminho}`, { ...o, headers: { Origin: base, Cookie: cookie, ...headers } });
  return chamar;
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
ok("cria tesoureiro", (await adm("/usuarios", "POST", { nome: "Teste Tes", login: "teste.tes", perfil: "tesoureiro", senha: senha + "i" })).s === 201);
ok("cria consulta", (await adm("/usuarios", "POST", { nome: "Teste Con", login: "teste.con", perfil: "consulta", senha: senha + "i" })).s === 201);
ok("senha errada", (await tes("/auth/login", "POST", { login: "teste.tes", senha: "errada" })).s === 401);
const inicial = senha + "i";
ok("login", (await tes("/auth/login", "POST", { login: "teste.tes", senha: inicial })).d.usuario.trocarSenha === true);
await con("/auth/login", "POST", { login: "teste.con", senha: inicial });
ok("senha inicial não abre nada", (await tes("/lancamentos?mes=2026-12")).s === 403 && (await tes("/painel")).s === 403 && (await tes("/lancamentos", "POST", {})).s === 403);
ok("não repete a senha inicial", (await tes("/auth/trocar-senha", "POST", { senhaAtual: inicial, novaSenha: inicial })).s === 400);
ok("cria a própria senha e entra", (await tes("/auth/trocar-senha", "POST", { senhaAtual: inicial, novaSenha: senha })).s === 200 && (await tes("/lancamentos?mes=2026-12")).s === 200);
await con("/auth/trocar-senha", "POST", { senhaAtual: inicial, novaSenha: senha });
const idCon = (await adm("/usuarios")).d.find((u) => u.login === "teste.con").id;
await adm(`/usuarios/${idCon}/senha`, "POST", { senha: inicial });
await con("/auth/login", "POST", { login: "teste.con", senha: inicial });
ok("senha redefinida pelo admin também pede troca", (await con("/lancamentos?mes=2026-12")).s === 403);
await con("/auth/trocar-senha", "POST", { senhaAtual: inicial, novaSenha: senha });
ok("admin não precisa trocar a que ele criou", (await adm("/auth/sessao")).d.usuario.trocarSenha === false);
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
const { s, d } = await adm("/lancamentos", "POST", rec);
ok("lança receita", s === 201, d);
ok("saldo sobe", saldo(await mes(), "Banco") === banco0 + 10050);
ok("edita para despesa", (await adm(`/lancamentos/${d.id}`, "PUT", { ...rec, tipo: "despesa", valor: 5000 })).s === 200);
ok("saldo desce", saldo(await mes(), "Banco") === banco0 - 5000);
ok("vira transferência", (await adm(`/lancamentos/${d.id}`, "PUT", { ...rec, tipo: "transferencia", contaId: conta("Dinheiro"), contaDestinoId: conta("Banco"), valor: 20000 })).s === 200);
const m1 = await mes();
ok("transferência move entre contas", saldo(m1, "Banco") === banco0 + 20000 && saldo(m1, "Dinheiro") === dinheiro0 - 20000);
ok("transferência não tem categoria", m1.lancamentos.find((l) => l.id === d.id).categoriaId === null);
for (const [nome, muda] of [["valor zero", { valor: 0 }], ["valor quebrado", { valor: 1.5 }], ["sem descrição", { descricao: " " }], ["data inválida", { data: "2026-02-30" }], ["data antes de 2025", { data: "2024-12-31" }], ["categoria inexistente", { categoriaId: 99999 }]])
  ok(`recusa ${nome}`, (await adm("/lancamentos", "POST", { ...rec, ...muda })).s === 400);
ok("recusa mesma conta", (await adm("/lancamentos", "POST", { ...rec, tipo: "transferencia", contaDestinoId: rec.contaId })).s === 400);
ok("consulta vê", (await con("/lancamentos?mes=2026-12")).s === 200);
ok("consulta não lança", (await con("/lancamentos", "POST", rec)).s === 403);
ok("consulta não exclui", (await con(`/lancamentos/${d.id}`, "DELETE")).s === 403);

// Quem lança despesas
const desp = { ...rec, tipo: "despesa", categoriaId: cat("Energia"), descricao: "TESTE LUZ", valor: 3000 };
ok("tesoureiro não lança receita", (await tes("/lancamentos", "POST", rec)).s === 403);
ok("tesoureiro não lança transferência", (await tes("/lancamentos", "POST", { ...rec, tipo: "transferencia", contaDestinoId: conta("Dinheiro") })).s === 403);
const minha = (await tes("/lancamentos", "POST", desp)).d.id;
ok("tesoureiro lança despesa", !!minha);
ok("tesoureiro edita a própria", (await tes(`/lancamentos/${minha}`, "PUT", { ...desp, valor: 3100 })).s === 200);
ok("não transforma em receita", (await tes(`/lancamentos/${minha}`, "PUT", rec)).s === 403);
ok("não mexe no que outro lançou", (await tes(`/lancamentos/${d.id}`, "PUT", desp)).s === 403 && (await tes(`/lancamentos/${d.id}`, "DELETE")).s === 403);

// Comprovantes
const pdf = Buffer.concat([Buffer.from("%PDF-1.4\n"), randomBytes(3_900_000)]), png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), randomBytes(2000)]);
const envia = (quem, id, corpo, nome = "conta de luz ção.pdf") => quem.bruto(`/lancamentos/${id}/anexos`, { method: "POST", body: corpo, headers: { "Content-Type": "application/pdf", "X-Nome-Arquivo": encodeURIComponent(nome) } });
const t0 = Date.now(), up = await envia(tes, minha, pdf);
ok(`anexa PDF de 3,9 MB (${Date.now() - t0} ms)`, up.status === 201, up.status);
const { id: idPdf } = await up.json();
const down = await con.bruto(`/anexos/${idPdf}`);
ok("comprovante volta idêntico", pdf.equals(Buffer.from(await down.arrayBuffer())) && down.headers.get("content-type") === "application/pdf");
ok("sem login não abre comprovante", (await anon.bruto(`/anexos/${idPdf}`)).status === 401);
ok("recusa HTML disfarçado de PDF", (await envia(tes, minha, Buffer.from("<html><script>1</script>"))).status === 400);
// Em produção responde 413; no servidor de desenvolvimento a conexão cai antes (500).
ok("recusa acima de 4 MB", (await envia(tes, minha, Buffer.concat([pdf, randomBytes(400_000)]))).status >= 400);
ok("consulta não anexa", (await envia(con, minha, png)).status === 403);
ok("não anexa no que outro lançou", (await envia(tes, d.id, png)).status === 403);
ok("admin anexa em qualquer um", (await envia(adm, minha, png, "nota.png")).status === 201);
const comAnexos = (await mes()).lancamentos.find((l) => l.id === minha).anexos;
ok("lista mostra os anexos", comAnexos.length === 2 && comAnexos[0].nome === "conta de luz ção.pdf" && comAnexos[1].tipo === "image/png", comAnexos);
for (let i = 0; i < 3; i++) await envia(tes, minha, png);
ok("máximo de 5 anexos", (await envia(tes, minha, png)).status === 400);
ok("remove anexo", (await tes(`/anexos/${idPdf}`, "DELETE")).s === 200 && (await tes.bruto(`/anexos/${idPdf}`)).status === 404);
await sql`insert into fechamentos (mes, saldo_banco, saldo_dinheiro) values ('2026-12-01', 0, 0)`;
ok("mês fechado não aceita anexo", (await envia(adm, minha, png)).status === 409 && (await adm(`/anexos/${comAnexos[1].id}`, "DELETE")).s === 409);
await sql`delete from fechamentos`;
ok("excluir a despesa leva os anexos", (await tes(`/lancamentos/${minha}`, "DELETE")).s === 200 && !(await sql`select 1 from anexos where lancamento_id = ${minha}`).length);

// Categorias
const cats = async () => (await adm("/categorias")).d;
const nova = { nome: "TESTE CAT", essencial: true, valorReferencia: 5000, ativo: true };
await sql`delete from categorias where nome like 'TESTE CAT%'`;
ok("tesoureiro não gerencia categorias", (await tes("/categorias")).s === 403 && (await tes("/categorias", "POST", nova)).s === 403);
const a = (await adm("/categorias", "POST", nova)).d.id, b = (await adm("/categorias", "POST", { ...nova, nome: "TESTE CAT 2" })).d.id;
ok("cria categorias", a > 0 && b > 0);
ok("recusa nome repetido com espaço e acento", (await adm("/categorias", "POST", { ...nova, nome: "téste  cat" })).s === 409);
ok("edita categoria", (await adm(`/categorias/${a}`, "PUT", { ...nova, essencial: false, valorReferencia: null })).s === 200);
const lancCat = (await tes("/lancamentos", "POST", { ...desp, categoriaId: a })).d.id;
await sql`insert into fechamentos (mes, saldo_banco, saldo_dinheiro) values ('2026-12-01', 0, 0)`;
const antesJuntar = (await mes()).saldos;
ok("junta mesmo com mês fechado", (await adm(`/categorias/${a}/juntar`, "POST", { destinoId: b })).s === 200);
const depoisJuntar = await mes();
ok("lançamento mudou de categoria", depoisJuntar.lancamentos.find((l) => l.id === lancCat).categoriaId === b);
ok("juntar não muda saldos", JSON.stringify(antesJuntar) === JSON.stringify(depoisJuntar.saldos));
ok("categoria antiga some", !(await cats()).some((x) => x.id === a) && (await cats()).find((x) => x.id === b).despesas === 1);
ok("mês continua travado depois", (await adm(`/lancamentos/${lancCat}`, "DELETE")).s === 409);
await sql`delete from fechamentos`;
const [hj] = await sql`select antes from historico where acao = 'juntar' order by id desc limit 1`;
ok("histórico guarda o que foi juntado", hj.antes.nome === "TESTE CAT" && hj.antes.lancamentos.join() === lancCat, hj);
ok("não junta consigo mesma", (await adm(`/categorias/${b}/juntar`, "POST", { destinoId: b })).s === 400);
await adm(`/lancamentos/${lancCat}`, "DELETE");
await sql`delete from categorias where id = ${b}`;

// Dashboard
ok("painel exige login", (await anon("/painel")).s === 401);
const { d: pn } = await tes("/painel");
const cent = (v) => Math.round(v * 100), somaMeses = (o) => cent(Object.values(o).reduce((x, y) => x + y, 0));
const porCategoria = (m) => Object.values(m).reduce((x, o) => x + somaMeses(o), 0);
ok("categorias somam o total do painel", porCategoria(pn.receitas) === somaMeses(pn.totalReceitas) && porCategoria(pn.despesas) === somaMeses(pn.totalDespesas));
const [real] = await sql`select sum(valor) filter (where tipo = 'receita')::int r, sum(valor) filter (where tipo = 'despesa')::int d from lancamentos`;
ok("transferência fica fora dos totais", somaMeses(pn.totalReceitas) === real.r && somaMeses(pn.totalDespesas) === real.d);
for (const m of ["2025-06", "2025-12", "2026-12"]) {
  const ate = pn.transacoes.filter((t) => `${t.mesAno.slice(3)}-${t.mesAno.slice(0, 2)}` <= m);
  const { saldos: esp } = (await tes(`/lancamentos?mes=${m}`)).d;
  ok(`saldo por conta igual ao da tela em ${m}`, esp.every((s) => cent(pn.saldosIniciais[s.nome] + ate.filter((t) => t.conta === s.nome).reduce((x, t) => x + t.entrada - t.saida, 0)) === s.atual));
}

const cabe = (await sql`select id from lancamentos where data = '2026-11-01' limit 1`)[0].id;
await sql`insert into fechamentos (mes, saldo_banco, saldo_dinheiro) values ('2026-11-01', 0, 0)`;
ok("mês fechado não aceita novo", (await adm("/lancamentos", "POST", { ...rec, data: "2026-11-30" })).s === 409);
ok("mês anterior ao fechado também não", (await adm("/lancamentos", "POST", { ...rec, data: "2026-03-10" })).s === 409);
ok("mês fechado não exclui", (await adm(`/lancamentos/${cabe}`, "DELETE")).s === 409);
ok("não move para mês fechado", (await adm(`/lancamentos/${d.id}`, "PUT", { ...rec, data: "2026-11-30" })).s === 409);
ok("mês seguinte continua aberto", (await tes("/lancamentos?mes=2026-12")).d.fechado === false && (await tes("/lancamentos?mes=2026-11")).d.fechado === true);
await sql`delete from fechamentos`;

// Fechar e reabrir o mês
const corpo = async (m) => {
  const { saldos: s } = (await adm(`/lancamentos?mes=${m}`)).d;
  return { saldoBanco: s.find((x) => x.nome === "Banco").atual, saldoDinheiro: s.find((x) => x.nome === "Dinheiro").atual };
};
const set = await corpo("2026-09"), nov = await corpo("2026-11");
ok("só admin fecha e reabre", (await tes("/fechamentos/2026-09", "POST", set)).s === 403 && (await tes("/fechamentos/2026-09", "DELETE")).s === 403 && (await con("/fechamentos/2026-09", "POST", set)).s === 403);
ok("não fecha com saldo diferente", (await adm("/fechamentos/2026-09", "POST", { ...set, saldoBanco: set.saldoBanco + 1 })).s === 409);
ok("não fecha mês futuro", (await adm("/fechamentos/2099-01", "POST", set)).s === 400);
ok("fecha setembro e depois novembro", (await adm("/fechamentos/2026-09", "POST", set)).s === 201 && (await adm("/fechamentos/2026-11", "POST", nov)).s === 201);
ok("não fecha mês já travado", (await adm("/fechamentos/2026-10", "POST", await corpo("2026-10"))).s === 409);
const fech = (await tes("/lancamentos?mes=2026-10")).d;
ok("tela mostra o fechamento", fech.fechado && fech.ultimoFechamento.mes === "2026-11" && fech.ultimoFechamento.por && fech.fechamentoAnterior === "2026-09", fech.ultimoFechamento);
ok("mês fechado pela tela trava lançamento", (await adm("/lancamentos", "POST", { ...rec, data: "2026-10-05" })).s === 409);
ok("só reabre o último", (await adm("/fechamentos/2026-09", "DELETE")).s === 409 && (await adm("/fechamentos/2026-11", "DELETE")).s === 200);
ok("setembro segue fechado e outubro abriu", (await adm("/lancamentos?mes=2026-09")).d.fechado === true && (await adm("/lancamentos?mes=2026-10")).d.fechado === false);
ok("reabre setembro", (await adm("/fechamentos/2026-09", "DELETE")).s === 200 && (await adm("/lancamentos?mes=2026-09")).d.fechado === false);
const hf = await sql`select acao from historico where entidade = 'fechamentos' order by id desc limit 4`;
ok("histórico do fechamento", hf.map((x) => x.acao).join() === "reabrir_mes,reabrir_mes,fechar_mes,fechar_mes", hf);

ok("exclui", (await adm(`/lancamentos/${d.id}`, "DELETE")).s === 200);
const m2 = await mes();
ok("saldo volta ao original", saldo(m2, "Banco") === banco0 && saldo(m2, "Dinheiro") === dinheiro0);
const h = await sql`select acao from historico where entidade = 'lancamentos' and entidade_id = ${d.id} order by id`;
ok("histórico só do que foi gravado", h.map((x) => x.acao).join() === "criar,editar,editar,excluir", h);
await adm("/usuarios/" + (await adm("/usuarios")).d.find((u) => u.login === "teste.con").id, "PUT", { nome: "Teste Con", perfil: "consulta", ativo: false });
ok("usuário inativado perde a sessão", (await con("/lancamentos?mes=2026-12")).s === 401);
if (process.argv[2]) writeFileSync(process.argv[2], senha);
console.log(falhas ? `${falhas} FALHA(S)` : "Tudo certo.");
process.exitCode = falhas ? 1 : 0;
