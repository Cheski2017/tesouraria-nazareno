import { useLayoutEffect, useState, type ReactNode } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";
import { useSessao } from "./lib/sessao";
import { Categorias } from "./pages/Categorias";
import { Configuracao } from "./pages/Configuracao";
import { Conta } from "./pages/Conta";
import { Lancamentos } from "./pages/Lancamentos";
import { Login } from "./pages/Login";
import { TrocaObrigatoria } from "./pages/TrocaObrigatoria";
import { Usuarios } from "./pages/Usuarios";

type Tema = "auto" | "light" | "dark";
const CHAVE_TEMA = "tesouraria-theme";

function lerTema(): Tema {
  try {
    const valor = localStorage.getItem(CHAVE_TEMA);
    return valor === "light" || valor === "dark" ? valor : "auto";
  } catch {
    return "auto";
  }
}

function ControleTema({ tema, onChange }: { tema: Tema; onChange: (tema: Tema) => void }) {
  return (
    <label className="tema-controle">
      <span>Tema</span>
      <select aria-label="Tema de aparência" value={tema} onChange={(e) => onChange(e.target.value as Tema)}>
        <option value="auto">Automático</option>
        <option value="light">Claro</option>
        <option value="dark">Escuro</option>
      </select>
    </label>
  );
}

export function App() {
  const { usuario, precisaConfigurar, carregando } = useSessao();
  const [tema, setTema] = useState<Tema>(lerTema);
  useLayoutEffect(() => {
    const preferencia = window.matchMedia("(prefers-color-scheme: dark)");
    const aplicar = () => {
      document.documentElement.dataset.theme = tema === "auto" ? (preferencia.matches ? "dark" : "light") : tema;
    };
    aplicar();
    preferencia.addEventListener("change", aplicar);
    const sincronizar = (e: StorageEvent) => {
      if (e.key === CHAVE_TEMA || e.key === null) setTema(lerTema());
    };
    window.addEventListener("storage", sincronizar);
    return () => {
      preferencia.removeEventListener("change", aplicar);
      window.removeEventListener("storage", sincronizar);
    };
  }, [tema]);
  const escolherTema = (novo: Tema) => {
    setTema(novo);
    try { localStorage.setItem(CHAVE_TEMA, novo); } catch { /* preferência válida nesta sessão */ }
  };
  const controleTema = <ControleTema tema={tema} onChange={escolherTema} />;
  if (carregando) return <div className="vazio">Carregando…</div>;
  if (!usuario) return precisaConfigurar ? <Configuracao /> : <Login controleTema={controleTema} />;
  if (usuario.trocarSenha) return <TrocaObrigatoria />;

  return (
    <Layout controleTema={controleTema}>
      <Routes>
        <Route path="/" element={<Navigate to="/lancamentos" replace />} />
        <Route path="/lancamentos" element={<Lancamentos />} />
        {usuario.perfil === "admin" && <Route path="/categorias" element={<Categorias />} />}
        {usuario.perfil === "admin" && <Route path="/usuarios" element={<Usuarios />} />}
        <Route path="/conta" element={<Conta />} />
        <Route path="*" element={<div className="w vazio">Página não encontrada.</div>} />
      </Routes>
    </Layout>
  );
}

function Layout({ children, controleTema }: { children: ReactNode; controleTema: ReactNode }) {
  const { usuario, sair } = useSessao();
  return (
    <>
      <header className="topo">
        <div className="in">
          <span className="marca"><img src="/icones/icone-192.png" alt="" /><span>Naza<span className="marca-accent">Controller</span></span></span>
          <nav className="nav">
            <NavLink to="/lancamentos">Lançamentos</NavLink>
            <a href="/dashboard.html">Dashboard</a>
            {usuario?.perfil === "admin" && <NavLink to="/categorias">Categorias</NavLink>}
            {usuario?.perfil === "admin" && <NavLink to="/usuarios">Usuários</NavLink>}
          </nav>
          <div className="eu">
            {controleTema}
            <NavLink to="/conta" title="Minha conta">
              {usuario?.nome}
            </NavLink>
            <button className="btn sm" onClick={sair}>
              Sair
            </button>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
