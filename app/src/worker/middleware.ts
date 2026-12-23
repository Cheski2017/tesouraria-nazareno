import { zValidator } from "@hono/zod-validator";
import { createMiddleware } from "hono/factory";
import type { ValidationTargets } from "hono";
import type { ZodType } from "zod";
import { criarDb } from "./db/client";
import { ErroApi } from "./lib/erros";
import { lerSessao } from "./lib/sessao";
import type { AppEnv } from "./types";

export const comDb = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.env.DATABASE_URL) throw new ErroApi(500, "DATABASE_URL não configurada.");
  c.set("db", criarDb(c.env.DATABASE_URL));
  await next();
});

export const exigirLogin = createMiddleware<AppEnv>(async (c, next) => {
  const usuario = await lerSessao(c);
  if (!usuario) throw new ErroApi(401, "Sessão expirada. Entre novamente.");
  c.set("usuario", usuario);
  await next();
});

/** Com a senha inicial, só dá para trocá-la (rotas /auth). */
export const exigirSenhaPropria = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get("usuario").trocarSenha) throw new ErroApi(403, "Crie sua própria senha para continuar.");
  await next();
});

export const exigirAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get("usuario")?.perfil !== "admin") throw new ErroApi(403, "Acesso restrito a administradores.");
  await next();
});

/** zValidator com resposta de erro amigável: { erro: "<primeira mensagem>" }. */
export const validar = <T extends ZodType, K extends keyof ValidationTargets>(alvo: K, schema: T) =>
  zValidator(alvo, schema, (r, c) => {
    if (!r.success) {
      const msg = r.error.issues[0]?.message ?? "Dados inválidos.";
      return c.json({ erro: msg }, 400);
    }
  });

/** Quem só consulta não grava nada. */
export const exigirLancador = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get("usuario")?.perfil === "consulta") throw new ErroApi(403, "Seu acesso é só de consulta.");
  await next();
});
