import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export class ErroApi extends HTTPException {
  constructor(status: ContentfulStatusCode, mensagem: string) {
    super(status, { message: mensagem });
  }
}

export const naoEncontrado = (o = "Registro") => new ErroApi(404, `${o} não encontrado.`);

/** Extrai o código de erro do Postgres, mesmo quando o Drizzle embrulha o erro do driver. */
export function codigoPg(e: unknown): string | undefined {
  let atual: unknown = e;
  for (let i = 0; i < 4 && atual && typeof atual === "object"; i++) {
    const code = (atual as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    atual = (atual as { cause?: unknown }).cause;
  }
  return undefined;
}
