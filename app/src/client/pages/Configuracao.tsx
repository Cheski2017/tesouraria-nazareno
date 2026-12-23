import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { useSessao } from "../lib/sessao";

/** Primeiro acesso: cria o administrador inicial. Exige o SETUP_TOKEN configurado no servidor. */
export function Configuracao() {
  const { atualizar } = useSessao();
  const [v, setV] = useState({ token: "", nome: "", login: "", senha: "", confirma: "" });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const muda = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    if (v.senha !== v.confirma) return setErro("As senhas não conferem.");
    setEnviando(true);
    try {
      await api("/auth/setup", { body: { token: v.token, nome: v.nome, login: v.login, senha: v.senha } });
      await atualizar();
    } catch (e) {
      setErro((e as Error).message);
      setEnviando(false);
    }
  };

  return (
    <div className="login">
      <div className="card">
        <h1>Configuração inicial</h1>
        <p className="mu pq" style={{ marginTop: 4 }}>
          Nenhum usuário cadastrado ainda. Crie o primeiro administrador do sistema.
        </p>
        <form onSubmit={salvar}>
          <label htmlFor="token">Token de configuração (SETUP_TOKEN do servidor)</label>
          <input id="token" type="password" autoComplete="off" value={v.token} onChange={muda("token")} />
          <label htmlFor="nome">Seu nome</label>
          <input id="nome" type="text" value={v.nome} onChange={muda("nome")} />
          <label htmlFor="login">Usuário</label>
          <input id="login" type="text" autoCapitalize="none" autoComplete="username" value={v.login} onChange={muda("login")} />
          <label htmlFor="senha">Senha (mínimo 10 caracteres)</label>
          <input id="senha" type="password" autoComplete="new-password" value={v.senha} onChange={muda("senha")} />
          <label htmlFor="confirma">Confirme a senha</label>
          <input id="confirma" type="password" autoComplete="new-password" value={v.confirma} onChange={muda("confirma")} />
          <div className="err">{erro}</div>
          <button className="btn lg" disabled={enviando}>
            Criar administrador
          </button>
        </form>
      </div>
    </div>
  );
}
