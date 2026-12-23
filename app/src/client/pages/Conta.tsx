import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { useSessao } from "../lib/sessao";
import { rotuloPerfil } from "../lib/tipos";
import { useToast } from "../lib/toast";

export function Conta() {
  const { usuario } = useSessao();
  const toast = useToast();
  const [v, setV] = useState({ senhaAtual: "", novaSenha: "", confirma: "" });
  const [erro, setErro] = useState("");
  const muda = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    if (v.novaSenha !== v.confirma) return setErro("As senhas não conferem.");
    try {
      await api("/auth/trocar-senha", { body: { senhaAtual: v.senhaAtual, novaSenha: v.novaSenha } });
      setV({ senhaAtual: "", novaSenha: "", confirma: "" });
      toast("Senha alterada. Outras sessões abertas foram encerradas.");
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  return (
    <div className="w estreito">
      <div className="cab">
        <h1>Minha conta</h1>
      </div>
      <div className="card">
        <div className="dt">
          <span>Nome</span>
          <span>{usuario?.nome}</span>
          <span>Usuário</span>
          <span>{usuario?.login}</span>
          <span>Perfil</span>
          <span>{usuario && rotuloPerfil[usuario.perfil]}</span>
        </div>
      </div>
      <form className="card" onSubmit={salvar}>
        <h2>Trocar senha</h2>
        <label htmlFor="sa">Senha atual</label>
        <input id="sa" type="password" autoComplete="current-password" value={v.senhaAtual} onChange={muda("senhaAtual")} />
        <label htmlFor="ns">Nova senha (mínimo 10 caracteres)</label>
        <input id="ns" type="password" autoComplete="new-password" value={v.novaSenha} onChange={muda("novaSenha")} />
        <label htmlFor="cs">Confirme a nova senha</label>
        <input id="cs" type="password" autoComplete="new-password" value={v.confirma} onChange={muda("confirma")} />
        <div className="err">{erro}</div>
        <button className="btn">Salvar nova senha</button>
      </form>
    </div>
  );
}
