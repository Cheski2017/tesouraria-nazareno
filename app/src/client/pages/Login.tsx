import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { useSessao } from "../lib/sessao";

export function Login() {
  const { atualizar } = useSessao();
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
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
    <div className="login">
      <div className="card">
        <h1>NazaController</h1>
        <p className="mu pq" style={{ marginTop: 4 }}>
          Tesouraria da Igreja do Nazareno. Entre com seu usuário e senha.
        </p>
        <form onSubmit={entrar}>
          <label htmlFor="login">Usuário</label>
          <input id="login" type="text" autoCapitalize="none" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} autoFocus />
          <label htmlFor="senha">Senha</label>
          <input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
          <div className="err">{erro}</div>
          <button className="btn lg" disabled={enviando}>
            {enviando ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <p className="mu pq">Esqueceu a senha? Peça a um administrador do sistema para redefini-la.</p>
      </div>
    </div>
  );
}
