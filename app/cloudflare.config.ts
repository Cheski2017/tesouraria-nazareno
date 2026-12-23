import { bindings, defineConfig } from "cf/config";

/**
 * Configuração do Worker (substitui o wrangler.jsonc).
 * Segredos:
 *   local     → arquivo .dev.vars (veja .dev.vars.example)
 *   produção  → cf workers secrets (ou painel da Cloudflare)
 */
export default defineConfig({
  worker: {
    name: "nazacontroller",
    compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/worker/index.ts",
    observability: { enabled: true },
    // SPA: rotas desconhecidas devolvem o index.html; /api/* vai sempre para o Worker.
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      DATABASE_URL: bindings.secret(),
      SETUP_TOKEN: bindings.secret(),
    },
  },
});
