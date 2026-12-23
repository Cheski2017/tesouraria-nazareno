import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { categoriaSchema, idCategoria, juntarSchema } from "../../shared/schemas";
import type { Db } from "../db/client";
import { categorias } from "../db/schema";
import { ErroApi, naoEncontrado } from "../lib/erros";
import { registroHistorico } from "../lib/historico";
import { porNome } from "../lib/ordem";
import { exigirAdmin, validar } from "../middleware";
import type { AppEnv } from "../types";

const param = validar("param", z.object({ id: idCategoria }));

const chave = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f\s]/g, "")
    .toLowerCase();

/** "Ação Social / Doação" e "acao social/doacao" contam como o mesmo nome. */
async function exigirNomeLivre(db: Db, nome: string, menos?: number) {
  const lista = await db.select({ id: categorias.id, nome: categorias.nome }).from(categorias);
  const igual = lista.find((c) => c.id !== menos && chave(c.nome) === chave(nome));
  if (igual) throw new ErroApi(409, `Já existe a categoria "${igual.nome}".`);
}

const buscar = async (db: Db, id: number) => {
  const [c] = await db.select().from(categorias).where(eq(categorias.id, id));
  if (!c) throw naoEncontrado("Categoria");
  return c;
};

export const categoriasRoutes = new Hono<AppEnv>()
  .use(exigirAdmin)
  .get("/", async (c) => {
    const usos = (tipo: string) =>
      sql<number>`(select count(*)::int from lancamentos l where l.categoria_id = "categorias"."id" and l.tipo = ${tipo})`;
    const lista = await c
      .get("db")
      .select({
        id: categorias.id,
        nome: categorias.nome,
        essencial: categorias.essencial,
        valorReferencia: categorias.valorReferencia,
        ativo: categorias.ativo,
        receitas: usos("receita"),
        despesas: usos("despesa"),
      })
      .from(categorias);
    return c.json(lista.sort(porNome));
  })

  .post("/", validar("json", categoriaSchema), async (c) => {
    const d = c.req.valid("json");
    const db = c.get("db");
    await exigirNomeLivre(db, d.nome);
    const [nova] = await db.insert(categorias).values(d).returning();
    await registroHistorico(db, { usuarioId: c.get("usuario").id, acao: "criar", entidade: "categorias", entidadeId: String(nova.id), depois: nova });
    return c.json(nova, 201);
  })

  .put("/:id", param, validar("json", categoriaSchema), async (c) => {
    const { id } = c.req.valid("param");
    const d = c.req.valid("json");
    const db = c.get("db");
    const antes = await buscar(db, id);
    await exigirNomeLivre(db, d.nome, id);
    await db.batch([
      db.update(categorias).set(d).where(eq(categorias.id, id)),
      registroHistorico(db, { usuarioId: c.get("usuario").id, acao: "editar", entidade: "categorias", entidadeId: String(id), antes, depois: d }),
    ]);
    return c.json({ ok: true });
  })

  /** Passa lançamentos e regras para outra categoria e apaga esta. O histórico guarda quais lançamentos mudaram. */
  .post("/:id/juntar", param, validar("json", juntarSchema), async (c) => {
    const { id } = c.req.valid("param");
    const { destinoId } = c.req.valid("json");
    if (id === destinoId) throw new ErroApi(400, "Escolha outra categoria.");
    const db = c.get("db");
    const origem = await buscar(db, id);
    const destino = await buscar(db, destinoId);
    await db.batch([
      db.execute(sql`select set_config('app.juntando', '1', true)`),
      db.execute(sql`
        insert into historico (usuario_id, acao, entidade, entidade_id, antes, depois)
        select ${c.get("usuario").id}::uuid, 'juntar', 'categorias', ${String(id)},
          ${JSON.stringify(origem)}::jsonb || jsonb_build_object('lancamentos', coalesce(jsonb_agg(l.id), '[]'::jsonb)),
          ${JSON.stringify({ id: destino.id, nome: destino.nome })}::jsonb
        from lancamentos l where l.categoria_id = ${id}`),
      db.execute(sql`update lancamentos set categoria_id = ${destinoId} where categoria_id = ${id}`),
      db.execute(sql`update regras set categoria_id = ${destinoId} where categoria_id = ${id}`),
      db.delete(categorias).where(eq(categorias.id, id)),
    ]);
    return c.json({ ok: true });
  });
