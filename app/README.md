# NazaController — lançamentos

Lançamento de receitas, despesas e transferências da tesouraria. Hono + Drizzle + Neon, React + Vite, publicado na Cloudflare.

**O repositório é público:** planilhas, saldos e segredos nunca entram aqui (veja o `.gitignore` da raiz).

## Desenvolvimento

```powershell
npm install
npm run dev -- --port 5190     # usa .dev.vars (branch "dev" do Neon)
npm run typecheck
node scripts/testar-api.mjs    # teste de ponta a ponta, só no banco dev
```

## Publicação

Os segredos de produção ficam em `.dev.vars.producao` (fora do git).

```powershell
# Migrations em produção: a URL do ambiente tem prioridade sobre o .dev.vars
$env:DATABASE_URL = "<DATABASE_URL_DIRECT do .dev.vars.producao>"; npm run db:migrate; Remove-Item Env:DATABASE_URL
npm run deploy

# Só para criar ou trocar segredos
npm run build; npx cf deploy --prebuilt --secrets-file .dev.vars.producao
```

## Histórico da planilha

`scripts/extrair.py` lê as abas FECHAMENTO e gera `scripts/dados/planilha.json` (fora do git); `npm run db:importar` faz a carga única e `node scripts/importar.mjs --conferir` compara os saldos.
