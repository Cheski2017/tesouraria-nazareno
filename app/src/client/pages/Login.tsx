import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "../lib/api";
import { useSessao } from "../lib/sessao";

export function Login({ controleTema }: { controleTema: ReactNode }) {
  const { atualizar } = useSessao();
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await api("/auth/login", { body: { login, senha } });
      await atualizar();
    } catch (e) {
      setErro((e as Error).message);
      setEnviando(false);
    }
  };

  return (
    <main className="nc-login">
      <section className="nc-login-brand">
        <div className="nc-login-logo"><img src="/icones/icone-192.png" alt="Igreja do Nazareno" /></div>
        <div className="nc-login-name">Naza<span>Controller</span></div>
        <p>Igreja do Nazareno de Guarapuava</p>
        <div className="nc-login-message">
          <h1>Gestão financeira com propósito.</h1>
          <p>Receitas, despesas e prestação de contas da tesouraria em um só lugar.</p>
        </div>
        <blockquote>“Deus ama a quem dá com alegria.” <cite>2 Coríntios 9:7</cite></blockquote>
      </section>
      <section className="nc-login-access">
        <div className="nc-login-form">
          <div className="nc-login-toolbar">{controleTema}</div>
          <h2>Acessar o sistema</h2>
          <p>Entre com sua conta da tesouraria.</p>
          <form onSubmit={entrar}>
            <label htmlFor="login">Usuário</label>
            <input id="login" type="text" required autoCapitalize="none" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Seu usuário" autoFocus />
            <label htmlFor="senha">Senha</label>
            <div className="nc-password">
              <input id="senha" type={mostrarSenha ? "text" : "password"} required autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" />
              <button type="button" className="nc-show" aria-pressed={mostrarSenha} onClick={() => setMostrarSenha((v) => !v)}>{mostrarSenha ? "Ocultar" : "Mostrar"}</button>
            </div>
            {erro && <div className="err nc-login-error" role="alert">{erro}</div>}
            <button className="btn lg nc-entrar" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"} <span aria-hidden="true">→</span></button>
          </form>
          <p className="nc-help">Esqueceu a senha? Peça a um administrador do sistema para redefini-la.</p>
          <footer>Uso interno · Tesouraria Nazareno</footer>
        </div>
      </section>
    </main>
  );
}
