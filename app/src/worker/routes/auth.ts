import { count, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { loginSchema, setupSchema, trocarSenhaSchema } from "../../shared/schemas";
import { usuarios } from "../db/schema";
import { registroHistorico } from "../lib/historico";
import { ErroApi } from "../lib/erros";
import { gerarHashSenha, hashParaComparacaoFalsa, verificarSenha } from "../lib/senha";
import { criarSessao, encerrarSessao, encerrarSessoesDoUsuario, lerSessao } from "../lib/sessao";
import { exigirLogin, validar } from "../middleware";
import type { AppEnv } from "../types";

const MAX_TENTATIVAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;

export const authRoutes = new Hono<AppEnv>()
  /** Usuário logado (ou null) e se o sistema ainda precisa da configuração inicial. */
  .get("/sessao", async (c) => {
    const usuario = await lerSessao(c);
    if (usuario) return c.json({ usuario, precisaConfigurar: false });
    const [{ total }] = await c.get("db").select({ total: count() }).from(usuarios);
    return c.json({ usuario: null, precisaConfigurar: total === 0 });
  })

  /** Cria o primeiro administrador. Só funciona com o banco sem usuários e com o SETUP_TOKEN correto. */
  .post("/setup", validar("json", setupSchema), async (c) => {
    const dados = c.req.valid("json");
    if (!c.env.SETUP_TOKEN) throw new ErroApi(503, "SETUP_TOKEN não configurado no servidor.");
    if (dados.token !== c.env.SETUP_TOKEN) throw new ErroApi(403, "Token de configuração inválido.");
    const db = c.get("db");
    const senhaHash = await gerarHashSenha(dados.senha);
    // Insere apenas se a tabela estiver vazia (evita corrida entre duas configurações).
    const res = await db.execute<{ id: string }>(sql`
      insert into usuarios (nome, login, senha_hash, perfil)
      select ${dados.nome}, ${dados.login}, ${senhaHash}, 'admin'
      where not exists (select 1 from usuarios)
      returning id`);
    const id = res.rows[0]?.id;
    if (!id) throw new ErroApi(409, "O sistema já foi configurado.");
    await registroHistorico(db, { usuarioId: id, acao: "configuracao_inicial", entidade: "usuarios", entidadeId: id });
    await criarSessao(c, id);
    return c.json({ ok: true });
  })

  .post("/login", validar("json", loginSchema), async (c) => {
    const { login, senha } = c.req.valid("json");
    const db = c.get("db");
    const [u] = await db
      .select()
      .from(usuarios)
      .where(sql`lower(${usuarios.login}) = ${login}`)
      .limit(1);
    const invalido = new ErroApi(401, "Usuário ou senha incorretos.");

    if (!u) {
      await verificarSenha(senha, await hashParaComparacaoFalsa());
      throw invalido;
    }
    if (u.bloqueadoAte && u.bloqueadoAte > new Date()) {
      throw new ErroApi(429, "Muitas tentativas. Tente novamente em alguns minutos.");
    }
    const ok = await verificarSenha(senha, u.senhaHash);
    if (!ok || !u.ativo) {
      if (!ok) {
        const tentativas = u.tentativasFalhas + 1;
        await db
          .update(usuarios)
          .set({
            tentativasFalhas: tentativas >= MAX_TENTATIVAS ? 0 : tentativas,
            bloqueadoAte: tentativas >= MAX_TENTATIVAS ? new Date(Date.now() + BLOQUEIO_MS) : null,
          })
          .where(eq(usuarios.id, u.id));
      }
      throw invalido;
    }
    await db
      .update(usuarios)
      .set({ tentativasFalhas: 0, bloqueadoAte: null, ultimoAcesso: new Date() })
      .where(eq(usuarios.id, u.id));
    await criarSessao(c, u.id);
    return c.json({ usuario: { id: u.id, nome: u.nome, login: u.login, perfil: u.perfil, trocarSenha: u.trocarSenha } });
  })

  .post("/logout", async (c) => {
    await encerrarSessao(c);
    return c.json({ ok: true });
  })

  .post("/trocar-senha", exigirLogin, validar("json", trocarSenhaSchema), async (c) => {
    const { senhaAtual, novaSenha } = c.req.valid("json");
    const db = c.get("db");
    const eu = c.get("usuario");
    const [u] = await db.select({ senhaHash: usuarios.senhaHash }).from(usuarios).where(eq(usuarios.id, eu.id));
    if (!u || !(await verificarSenha(senhaAtual, u.senhaHash))) throw new ErroApi(400, "Senha atual incorreta.");
    if (novaSenha === senhaAtual) throw new ErroApi(400, "A nova senha precisa ser diferente da atual.");
    await db.update(usuarios).set({ senhaHash: await gerarHashSenha(novaSenha), trocarSenha: false }).where(eq(usuarios.id, eu.id));
    await encerrarSessoesDoUsuario(db, eu.id);
    await registroHistorico(db, { usuarioId: eu.id, acao: "trocar_senha", entidade: "usuarios", entidadeId: eu.id });
    await criarSessao(c, eu.id);
    return c.json({ ok: true });
  });
