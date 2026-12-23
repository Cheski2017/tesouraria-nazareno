import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { codigoPg } from "./lib/erros";
import { comDb, exigirLogin } from "./middleware";
import { authRoutes } from "./routes/auth";
import { lancamentosRoutes } from "./routes/lancamentos";
import { usuariosRoutes } from "./routes/usuarios";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
app.use(csrf());
app.use(bodyLimit({ maxSize: 100 * 1024, onError: (c) => c.json({ erro: "Requisição muito grande." }, 413) }));
app.use(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});
app.use(comDb);

app.route("/auth", authRoutes);

// Daqui em diante, tudo exige login.
app.use(exigirLogin);
app.route("/usuarios", usuariosRoutes);
app.route("/lancamentos", lancamentosRoutes);

app.notFound((c) => c.json({ erro: "Rota não encontrada." }, 404));

app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ erro: e.message || "Requisição não permitida." }, e.status);
  const codigo = codigoPg(e);
  if (codigo === "MF001") return c.json({ erro: "Este mês já foi fechado e não aceita alterações." }, 409);
  if (codigo === "23505") return c.json({ erro: "Já existe um registro com esses dados." }, 409);
  if (codigo === "23503") return c.json({ erro: "Conta ou categoria não encontrada." }, 400);
  console.error(e);
  return c.json({ erro: "Erro interno. Tente novamente." }, 500);
});

export default app;
