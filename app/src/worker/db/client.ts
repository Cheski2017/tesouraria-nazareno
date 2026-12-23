import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/** Cliente HTTP do Neon: sem conexão persistente, ideal para Workers. Atomicidade via db.batch(). */
export function criarDb(url: string) {
  return drizzle(neon(url), { schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof criarDb>;
