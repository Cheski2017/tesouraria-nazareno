import { useCallback, useEffect, useState } from "react";

export class ErroHttp extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

/** Chamada à API. Lança ErroHttp com a mensagem de erro do servidor. */
export async function api<T = unknown>(caminho: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(`/api${caminho}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
  });
  const dados = r.headers.get("content-type")?.includes("application/json") ? await r.json() : null;
  if (!r.ok) {
    if (r.status === 401 && !caminho.startsWith("/auth/")) window.dispatchEvent(new Event("sessao-expirada"));
    throw new ErroHttp(r.status, dados?.erro ?? `Erro ${r.status}.`);
  }
  return dados as T;
}

/** Envia um arquivo como corpo da requisição. */
export async function enviarArquivo(caminho: string, arquivo: File) {
  const r = await fetch(`/api${caminho}`, {
    method: "POST",
    headers: { "Content-Type": arquivo.type, "X-Nome-Arquivo": encodeURIComponent(arquivo.name) },
    body: arquivo,
    credentials: "same-origin",
  });
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event("sessao-expirada"));
    const dados = await r.json().catch(() => null);
    throw new ErroHttp(r.status, dados?.erro ?? `Erro ${r.status} ao enviar o arquivo.`);
  }
}

/** Carrega dados de um GET; `recarregar()` busca de novo. Passe null para não buscar. */
export function useApi<T>(caminho: string | null) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(!!caminho);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    if (!caminho) {
      setDados(null);
      setCarregando(false);
      return;
    }
    let vivo = true;
    setCarregando(true);
    setErro(null);
    api<T>(caminho)
      .then((d) => vivo && setDados(d))
      .catch((e: Error) => vivo && setErro(e.message))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [caminho, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  return { dados, erro, carregando, recarregar, setDados };
}

export const qs = (o: Record<string, string | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};
