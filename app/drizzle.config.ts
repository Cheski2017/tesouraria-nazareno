import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Se DATABASE_URL (ou DATABASE_URL_DIRECT) vier do ambiente — ex.: migrar produção —, usa só ela
// e ignora o .dev.vars. Senão, lê o .dev.vars (banco dev).
const doAmbiente = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
if (!doAmbiente) config({ path: ".dev.vars", quiet: true });

// `db:generate` não conecta no banco; `db:migrate` falha com mensagem clara se a URL faltar.
const url = doAmbiente || process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL || "";
if (process.argv.includes("migrate")) {
  console.log(`Migrando: ${url.replace(/\/\/[^@]*@/, "//***@").replace(/\?.*/, "")}`);
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/worker/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
  casing: "snake_case",
  strict: true,
  verbose: true,
});
