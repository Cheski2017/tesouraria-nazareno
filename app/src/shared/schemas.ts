import { z } from "zod";

/* Validações usadas pela API. Mensagens em português. */

const texto = (campo: string, max = 200) =>
  z
    .string({ error: `Informe ${campo}.` })
    .trim()
    .min(1, `Informe ${campo}.`)
    .max(max, `${campo[0].toUpperCase()}${campo.slice(1)} muito longo.`);

export const id = z.uuid({ error: "Identificador inválido." });

export const senha = z
  .string()
  .min(6, "A senha deve ter ao menos 6 caracteres.")
  .max(200, "Senha muito longa.");

export const login = z
  .string({ error: "Informe o usuário." })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,40}$/, "O usuário deve ter de 3 a 40 letras, números, ponto ou hífen, sem espaços.");

/* ───────── Acesso ───────── */

export const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, "Informe o usuário.").max(100),
  senha: z.string().min(1, "Informe a senha.").max(200),
});

export const setupSchema = z.object({
  token: z.string().min(1, "Informe o token de configuração."),
  nome: texto("o nome"),
  login,
  senha,
});

export const trocarSenhaSchema = z.object({
  senhaAtual: z.string().min(1, "Informe a senha atual."),
  novaSenha: senha,
});

export const perfil = z.enum(["admin", "tesoureiro", "consulta"]);

export const usuarioCriarSchema = z.object({ nome: texto("o nome"), login, perfil, senha });

export const usuarioAtualizarSchema = z.object({ nome: texto("o nome"), perfil, ativo: z.boolean() });

export const redefinirSenhaSchema = z.object({ senha });

/* ───────── Categorias ───────── */

export const idCategoria = z.coerce.number().int().positive().max(2_147_483_647);

export const categoriaSchema = z.object({
  nome: texto("o nome", 80),
  essencial: z.boolean(),
  /** Em centavos. */
  valorReferencia: z.int().positive("O valor deve ser maior que zero.").max(100_000_000, "Valor alto demais.").nullable(),
  ativo: z.boolean(),
});

export const juntarSchema = z.object({ destinoId: z.int({ error: "Escolha a categoria." }).positive() });

/* ───────── Movimento ───────── */

export const TAMANHO_MAXIMO_ANEXO = 4 * 1024 * 1024;
export const MAXIMO_ANEXOS = 5;

export const mes = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Mês inválido.");

const comum = {
  data: z.iso.date({ error: "Data inválida." }).refine((d) => d >= "2025-01-01" && d < "2100", "Data fora do período do sistema."),
  contaId: z.int({ error: "Escolha a conta." }).positive(),
  descricao: texto("a descrição"),
  /** Em centavos. */
  valor: z.int({ error: "Informe o valor." }).positive("O valor deve ser maior que zero.").max(100_000_000, "Valor alto demais."),
};

export const lancamentoSchema = z
  .discriminatedUnion("tipo", [
    z.object({ ...comum, tipo: z.enum(["receita", "despesa"]), categoriaId: z.int({ error: "Escolha a categoria." }).positive() }),
    z.object({ ...comum, tipo: z.literal("transferencia"), contaDestinoId: z.int({ error: "Escolha a conta de destino." }).positive() }),
  ])
  .refine((l) => l.tipo !== "transferencia" || l.contaDestinoId !== l.contaId, "As contas de origem e destino devem ser diferentes.");

/** Saldos que o administrador viu ao fechar o mês, em centavos. */
export const fechamentoSchema = z.object({ saldoBanco: z.int(), saldoDinheiro: z.int() });
