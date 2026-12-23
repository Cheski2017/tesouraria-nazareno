import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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

function LinksNavegacao({ admin, aoNavegar }: { admin: boolean; aoNavegar?: () => void }) {
  return (
    <>
      <NavLink to="/lancamentos" onClick={aoNavegar}>Lançamentos</NavLink>
      <a href="/dashboard.html" onClick={aoNavegar}>Dashboard</a>
      {admin && <NavLink to="/categorias" onClick={aoNavegar}>Categorias</NavLink>}
      {admin && <NavLink to="/usuarios" onClick={aoNavegar}>Usuários</NavLink>}
    </>
  );
}

function Layout({ children, controleTema }: { children: ReactNode; controleTema: ReactNode }) {
  const { usuario, sair } = useSessao();
  const [menuAberto, setMenuAberto] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const admin = usuario?.perfil === "admin";
  const iniciais = usuario?.nome.trim().split(/\s+/).slice(0, 2).map((nome) => nome[0]?.toUpperCase()).join("") || "U";
  const fechar = () => setMenuAberto(false);

  useEffect(() => {
    if (!menuAberto) return;
    const aoClicarFora = (e: PointerEvent) => {
      if (e.target instanceof Node && !menu.current?.contains(e.target)) setMenuAberto(false);
    };
    const aoPressionar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuAberto(false);
        gatilho.current?.focus();
      }
    };
    document.addEventListener("pointerdown", aoClicarFora);
    document.addEventListener("keydown", aoPressionar);
    return () => {
      document.removeEventListener("pointerdown", aoClicarFora);
      document.removeEventListener("keydown", aoPressionar);
    };
  }, [menuAberto]);

  return (
    <>
      <header className="topo topo-v3">
        <div className="in">
          <NavLink to="/lancamentos" className="marca" onClick={fechar} aria-label="NazaController, lançamentos">
            <img src="/icones/icone-192.png" alt="" />
            <span>Naza<span className="marca-accent">Controller</span></span>
          </NavLink>
          <nav className="nav nav-ampla" aria-label="Navegação principal">
            <LinksNavegacao admin={admin} aoNavegar={fechar} />
          </nav>
          <div className="menu-util" ref={menu}>
            <button ref={gatilho} className="menu-gatilho" type="button" aria-label={menuAberto ? "Fechar menu" : "Abrir menu"} aria-expanded={menuAberto} aria-controls="menu-usuario" onClick={() => setMenuAberto((v) => !v)}>
              <span className="menu-compacto-icone" aria-hidden="true"><span /></span>
              <span className="menu-avatar" aria-hidden="true">{iniciais}</span>
              <span className="menu-nome">{usuario?.nome}</span>
              <span className="menu-compacto-texto">Menu</span>
              <span className="menu-chevron" aria-hidden="true">⌄</span>
            </button>
            <div id="menu-usuario" className="menu-painel" hidden={!menuAberto}>
              <div className="menu-perfil">
                <span className="menu-avatar" aria-hidden="true">{iniciais}</span>
                <div><strong>{usuario?.nome}</strong><small>{admin ? "Administrador" : usuario?.perfil === "tesoureiro" ? "Tesoureiro" : "Consulta"}</small></div>
              </div>
              <nav className="menu-links" aria-label="Navegação compacta">
                <LinksNavegacao admin={admin} aoNavegar={fechar} />
              </nav>
              <div className="menu-preferencias">
                <NavLink to="/conta" className="menu-conta" onClick={fechar}>Minha conta <span aria-hidden="true">›</span></NavLink>
                {controleTema}
                <button className="menu-sair" type="button" onClick={() => { fechar(); void sair(); }}>Sair do sistema</button>
              </div>
            </div>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
