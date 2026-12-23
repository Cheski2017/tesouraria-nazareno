import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { TAMANHO_MAXIMO_ANEXO } from "../shared/schemas";
import { codigoPg } from "./lib/erros";
import { comDb, exigirLogin, exigirSenhaPropria } from "./middleware";
import { anexosRoutes } from "./routes/anexos";
import { authRoutes } from "./routes/auth";
import { categoriasRoutes } from "./routes/categorias";
import { fechamentosRoutes } from "./routes/fechamentos";
import { lancamentosRoutes } from "./routes/lancamentos";
import { painelRoutes } from "./routes/painel";
import { usuariosRoutes } from "./routes/usuarios";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
app.use(csrf());
const limite = (maxSize: number, erro: string) => bodyLimit({ maxSize, onError: (c) => c.json({ erro }, 413) });
const limiteAnexo = limite(TAMANHO_MAXIMO_ANEXO, "Arquivo muito grande: o limite é 4 MB.");
const limitePadrao = limite(100 * 1024, "Requisição muito grande.");
app.use((c, next) => (c.req.path.endsWith("/anexos") ? limiteAnexo : limitePadrao)(c, next));
app.use(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});
app.use(comDb);

app.route("/auth", authRoutes);

// Daqui em diante, tudo exige login.
app.use(exigirLogin, exigirSenhaPropria);
app.route("/usuarios", usuariosRoutes);
app.route("/painel", painelRoutes);
app.route("/categorias", categoriasRoutes);
app.route("/fechamentos", fechamentosRoutes);
app.route("/lancamentos", lancamentosRoutes);
app.route("/", anexosRoutes);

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
