import { and, eq, gt, lt } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Db } from "../db/client";
import { sessoes, usuarios } from "../db/schema";
import type { AppEnv, UsuarioSessao } from "../types";

export const COOKIE_SESSAO = "naza_sessao";
const DURACAO_MS = 12 * 60 * 60 * 1000; // 12 h
const RENOVAR_ABAIXO_MS = 6 * 60 * 60 * 1000; // renova quando faltar menos de 6 h

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function idDoToken(token: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
}

function gravarCookie(c: Context<AppEnv>, token: string, expira: Date) {
  setCookie(c, COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
    expires: expira,
  });
}

export async function criarSessao(c: Context<AppEnv>, usuarioId: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const expira = new Date(Date.now() + DURACAO_MS);
  const db = c.get("db");
  await db.batch([
    db.insert(sessoes).values({
      id: await idDoToken(token),
      usuarioId,
      expiraEm: expira,
    }),
    // Faxina: remove sessões vencidas de qualquer usuário.
    db.delete(sessoes).where(lt(sessoes.expiraEm, new Date())),
  ]);
  gravarCookie(c, token, expira);
}

/** Lê o cookie, valida a sessão e o usuário; renova o prazo quando necessário. */
export async function lerSessao(c: Context<AppEnv>): Promise<UsuarioSessao | null> {
  const token = getCookie(c, COOKIE_SESSAO);
  if (!token || token.length > 100) return null;
  const db = c.get("db");
  const id = await idDoToken(token);
  const [linha] = await db
    .select({
      expiraEm: sessoes.expiraEm,
      id: usuarios.id,
      nome: usuarios.nome,
      login: usuarios.login,
      perfil: usuarios.perfil,
      trocarSenha: usuarios.trocarSenha,
    })
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(and(eq(sessoes.id, id), gt(sessoes.expiraEm, new Date()), eq(usuarios.ativo, true)))
    .limit(1);
  if (!linha) return null;

  if (linha.expiraEm.getTime() - Date.now() < RENOVAR_ABAIXO_MS) {
    const expira = new Date(Date.now() + DURACAO_MS);
    await db.update(sessoes).set({ expiraEm: expira }).where(eq(sessoes.id, id));
    gravarCookie(c, token, expira);
  }
  const { expiraEm: _, ...usuario } = linha;
  return usuario;
}

export async function encerrarSessao(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE_SESSAO);
  if (token) await c.get("db").delete(sessoes).where(eq(sessoes.id, await idDoToken(token)));
  deleteCookie(c, COOKIE_SESSAO, { path: "/" });
}

export async function encerrarSessoesDoUsuario(db: Db, usuarioId: string) {
  await db.delete(sessoes).where(eq(sessoes.usuarioId, usuarioId));
}
