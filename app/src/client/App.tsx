import type { ReactNode } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";
import { useSessao } from "./lib/sessao";
import { Categorias } from "./pages/Categorias";
import { Configuracao } from "./pages/Configuracao";
import { Conta } from "./pages/Conta";
import { Lancamentos } from "./pages/Lancamentos";
import { Login } from "./pages/Login";
import { TrocaObrigatoria } from "./pages/TrocaObrigatoria";
import { Usuarios } from "./pages/Usuarios";

export function App() {
  const { usuario, precisaConfigurar, carregando } = useSessao();
  if (carregando) return <div className="vazio">Carregando…</div>;
  if (!usuario) return precisaConfigurar ? <Configuracao /> : <Login />;
  if (usuario.trocarSenha) return <TrocaObrigatoria />;

  return (
    <Layout>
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

function Layout({ children }: { children: ReactNode }) {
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
