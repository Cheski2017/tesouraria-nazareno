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

## Dashboard

`public/dashboard.html` é o dashboard (página única, sem build), aberto pelo menu do sistema. Os dados vêm de
`GET /api/painel`, que exige login e soma os lançamentos por mês e categoria. Transferências aparecem nas
movimentações e no extrato por conta, mas não nos totais de receitas e despesas. Os custos essenciais vêm da tela Categorias.
O `index.html` da raiz só redireciona o endereço antigo (GitHub Pages) para o novo.

## Fechamento de mês

O administrador fecha o mês na tela de lançamentos, depois de conferir os saldos de Banco e Dinheiro. Um gatilho no banco
impede qualquer alteração no mês fechado e nos anteriores. Só o último mês fechado pode ser reaberto, e tudo fica no histórico.
