import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { id, redefinirSenhaSchema, usuarioAtualizarSchema, usuarioCriarSchema } from "../../shared/schemas";
import { usuarios } from "../db/schema";
import { registroHistorico } from "../lib/historico";
import { ErroApi, naoEncontrado } from "../lib/erros";
import { gerarHashSenha } from "../lib/senha";
import { encerrarSessoesDoUsuario } from "../lib/sessao";
import { exigirAdmin, validar } from "../middleware";
import type { AppEnv } from "../types";
import { z } from "zod";

const colunas = {
  id: usuarios.id,
  nome: usuarios.nome,
  login: usuarios.login,
  perfil: usuarios.perfil,
  ativo: usuarios.ativo,
  ultimoAcesso: usuarios.ultimoAcesso,
  criadoEm: usuarios.criadoEm,
};
const param = validar("param", z.object({ id }));

export const usuariosRoutes = new Hono<AppEnv>()
  .use(exigirAdmin)
  .get("/", async (c) => {
    const lista = await c.get("db").select(colunas).from(usuarios).orderBy(asc(usuarios.nome));
    return c.json(lista);
  })

  .post("/", validar("json", usuarioCriarSchema), async (c) => {
    const d = c.req.valid("json");
    const db = c.get("db");
    const [novo] = await db
      .insert(usuarios)
      .values({ nome: d.nome, login: d.login, perfil: d.perfil, senhaHash: await gerarHashSenha(d.senha), trocarSenha: true })
      .returning(colunas);
    await registroHistorico(db, {
      usuarioId: c.get("usuario").id,
      acao: "criar",
      entidade: "usuarios",
      entidadeId: novo.id,
      depois: { nome: d.nome, login: d.login, perfil: d.perfil },
    });
    return c.json(novo, 201);
  })

  .put("/:id", param, validar("json", usuarioAtualizarSchema), async (c) => {
    const { id: alvo } = c.req.valid("param");
    const d = c.req.valid("json");
    const eu = c.get("usuario");
    if (alvo === eu.id && (d.perfil !== "admin" || !d.ativo)) {
      throw new ErroApi(400, "Você não pode remover seu próprio acesso de administrador.");
    }
    const db = c.get("db");
    const [atual] = await db.update(usuarios).set(d).where(eq(usuarios.id, alvo)).returning(colunas);
    if (!atual) throw naoEncontrado("Usuário");
    if (!d.ativo) await encerrarSessoesDoUsuario(db, alvo);
    await registroHistorico(db, { usuarioId: eu.id, acao: "editar", entidade: "usuarios", entidadeId: alvo, depois: d });
    return c.json(atual);
  })

  .post("/:id/senha", param, validar("json", redefinirSenhaSchema), async (c) => {
    const { id: alvo } = c.req.valid("param");
    const db = c.get("db");
    const [u] = await db
      .update(usuarios)
      .set({
        senhaHash: await gerarHashSenha(c.req.valid("json").senha),
        trocarSenha: alvo !== c.get("usuario").id,
        tentativasFalhas: 0,
        bloqueadoAte: null,
      })
      .where(eq(usuarios.id, alvo))
      .returning({ id: usuarios.id });
    if (!u) throw naoEncontrado("Usuário");
    await encerrarSessoesDoUsuario(db, alvo);
    await registroHistorico(db, {
      usuarioId: c.get("usuario").id,
      acao: "redefinir_senha",
      entidade: "usuarios",
      entidadeId: alvo,
    });
    return c.json({ ok: true });
  });
