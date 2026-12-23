import { Buffer } from "node:buffer";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { MAXIMO_ANEXOS, id } from "../../shared/schemas";
import { anexos, lancamentos } from "../db/schema";
import { ErroApi, naoEncontrado } from "../lib/erros";
import { registroHistorico } from "../lib/historico";
import { exigirEdicao } from "../lib/permissoes";
import { exigirLancador, validar } from "../middleware";
import type { AppEnv } from "../types";

const param = validar("param", z.object({ id }));

/** O tipo vem dos primeiros bytes do arquivo, não do que o navegador informou. */
function tipoReal(b: Buffer) {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  return null;
}

function nomeArquivo(cabecalho: string | undefined) {
  try {
    return decodeURIComponent(cabecalho ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(0, 150) || "comprovante";
  } catch {
    return "comprovante";
  }
}

const mesFechado = sql<boolean>`exists(select 1 from fechamentos f where f.mes >= date_trunc('month', ${lancamentos.data}))`;
const exigirMesAberto = (fechado: boolean) => {
  if (fechado) throw new ErroApi(409, "Este mês já foi fechado e não aceita alterações.");
};

export const anexosRoutes = new Hono<AppEnv>()
  .post("/lancamentos/:id/anexos", exigirLancador, param, async (c) => {
    const { id: lancamentoId } = c.req.valid("param");
    const db = c.get("db");
    const eu = c.get("usuario");
    const [l] = await db
      .select({
        tipo: lancamentos.tipo,
        criadoPor: lancamentos.criadoPor,
        fechado: mesFechado,
        anexos: sql<number>`(select count(*)::int from anexos a where a.lancamento_id = "lancamentos"."id")`,
      })
      .from(lancamentos)
      .where(eq(lancamentos.id, lancamentoId));
    if (!l) throw naoEncontrado("Lançamento");
    exigirEdicao(eu, l);
    exigirMesAberto(l.fechado);
    if (l.anexos >= MAXIMO_ANEXOS) throw new ErroApi(400, `São no máximo ${MAXIMO_ANEXOS} comprovantes por lançamento.`);

    const bytes = Buffer.from(await c.req.arrayBuffer());
    const tipo = tipoReal(bytes);
    if (!tipo) throw new ErroApi(400, "Envie uma imagem (JPG ou PNG) ou um PDF.");
    const novo = { id: crypto.randomUUID(), lancamentoId, nome: nomeArquivo(c.req.header("X-Nome-Arquivo")), tipo, tamanho: bytes.length };
    await db.batch([
      db.insert(anexos).values({ ...novo, criadoPor: eu.id, conteudo: sql`decode(${bytes.toString("base64")}, 'base64')` }),
      registroHistorico(db, { usuarioId: eu.id, acao: "anexar", entidade: "lancamentos", entidadeId: lancamentoId, depois: novo }),
    ]);
    return c.json({ id: novo.id }, 201);
  })

  .get("/anexos/:id", param, async (c) => {
    const [a] = await c
      .get("db")
      .select({ nome: anexos.nome, tipo: anexos.tipo, base64: sql<string>`encode(${anexos.conteudo}, 'base64')` })
      .from(anexos)
      .where(eq(anexos.id, c.req.valid("param").id));
    if (!a) throw naoEncontrado("Comprovante");
    return c.body(new Uint8Array(Buffer.from(a.base64, "base64")), 200, {
      "Content-Type": a.tipo,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(a.nome).replace(/['()*]/g, (x) => `%${x.charCodeAt(0).toString(16)}`)}`,
    });
  })

  .delete("/anexos/:id", exigirLancador, param, async (c) => {
    const { id: alvo } = c.req.valid("param");
    const db = c.get("db");
    const eu = c.get("usuario");
    const [a] = await db
      .select({
        lancamentoId: anexos.lancamentoId,
        nome: anexos.nome,
        tamanho: anexos.tamanho,
        tipo: lancamentos.tipo,
        criadoPor: lancamentos.criadoPor,
        fechado: mesFechado,
      })
      .from(anexos)
      .innerJoin(lancamentos, eq(lancamentos.id, anexos.lancamentoId))
      .where(eq(anexos.id, alvo));
    if (!a) throw naoEncontrado("Comprovante");
    exigirEdicao(eu, a);
    exigirMesAberto(a.fechado);
    await db.batch([
      db.delete(anexos).where(eq(anexos.id, alvo)),
      registroHistorico(db, {
        usuarioId: eu.id,
        acao: "remover_anexo",
        entidade: "lancamentos",
        entidadeId: a.lancamentoId,
        antes: { id: alvo, nome: a.nome, tamanho: a.tamanho },
      }),
    ]);
    return c.json({ ok: true });
  });
