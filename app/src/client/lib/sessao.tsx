import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import type { Usuario } from "./tipos";

type Estado = {
  usuario: Usuario | null;
  precisaConfigurar: boolean;
  carregando: boolean;
  atualizar: () => Promise<void>;
  sair: () => Promise<void>;
};

const Ctx = createContext<Estado | null>(null);

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [precisaConfigurar, setPrecisa] = useState(false);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    try {
      const r = await api<{ usuario: Usuario | null; precisaConfigurar: boolean }>("/auth/sessao");
      setUsuario(r.usuario);
      setPrecisa(r.precisaConfigurar);
    } catch {
      setUsuario(null);
    } finally {
      setCarregando(false);
    }
  }, []);

  const sair = useCallback(async () => {
    await api("/auth/logout", { method: "POST", body: {} }).catch(() => {});
    setUsuario(null);
  }, []);

  useEffect(() => {
    atualizar();
    const expirou = () => setUsuario(null);
    window.addEventListener("sessao-expirada", expirou);
    return () => window.removeEventListener("sessao-expirada", expirou);
  }, [atualizar]);

  return <Ctx.Provider value={{ usuario, precisaConfigurar, carregando, atualizar, sair }}>{children}</Ctx.Provider>;
}

export function useSessao() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSessao fora do SessaoProvider");
  return s;
}
