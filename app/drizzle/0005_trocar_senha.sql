ALTER TABLE "usuarios" ADD COLUMN "trocar_senha" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Quem ainda usa a senha definida pelo administrador também cria a sua no próximo acesso.
UPDATE usuarios u SET trocar_senha = true
WHERE EXISTS (SELECT 1 FROM historico h WHERE h.entidade = 'usuarios' AND h.entidade_id = u.id::text AND h.acao = 'criar')
  AND NOT EXISTS (SELECT 1 FROM historico h WHERE h.entidade = 'usuarios' AND h.entidade_id = u.id::text AND h.acao = 'trocar_senha');
