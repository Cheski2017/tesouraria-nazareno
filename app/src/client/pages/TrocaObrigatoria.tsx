import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { useSessao } from "../lib/sessao";
import { useToast } from "../lib/toast";

/** Primeiro acesso, ou senha redefinida pelo administrador: só libera o sistema depois da troca. */
export function TrocaObrigatoria() {
  const { usuario, atualizar, sair } = useSessao();
  const toast = useToast();
  const [v, setV] = useState({ senhaAtual: "", novaSenha: "", confirma: "" });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const muda = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    if (v.novaSenha !== v.confirma) return setErro("As senhas não conferem.");
    setEnviando(true);
    try {
      await api("/auth/trocar-senha", { body: { senhaAtual: v.senhaAtual, novaSenha: v.novaSenha } });
      toast("Senha criada.");
      await atualizar();
    } catch (e) {
      setErro((e as Error).message);
      setEnviando(false);
    }
  };

  return (
    <div className="login">
      <form className="card" onSubmit={salvar}>
        <h1>Crie sua senha</h1>
        <p className="mu">Olá, {usuario?.nome}! A senha que você recebeu é provisória. Crie uma que só você saiba para continuar.</p>
        <label htmlFor="sa">Senha que você recebeu</label>
        <input id="sa" type="password" autoComplete="current-password" value={v.senhaAtual} onChange={muda("senhaAtual")} autoFocus />
        <label htmlFor="ns">Nova senha (mínimo 6 caracteres)</label>
        <input id="ns" type="password" autoComplete="new-password" value={v.novaSenha} onChange={muda("novaSenha")} />
        <label htmlFor="cs">Confirme a nova senha</label>
        <input id="cs" type="password" autoComplete="new-password" value={v.confirma} onChange={muda("confirma")} />
        <div className="err">{erro}</div>
        <button className="btn lg" disabled={enviando}>
          Salvar e entrar
        </button>
        <button type="button" className="lnk" style={{ marginTop: 12 }} onClick={sair}>
          Sair
        </button>
      </form>
    </div>
  );
}
