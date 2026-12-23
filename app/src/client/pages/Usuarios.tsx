import { useState, type FormEvent } from "react";
import { Modal } from "../components/Modal";
import { api, useApi } from "../lib/api";
import { dataHoraBR } from "../lib/formato";
import { useSessao } from "../lib/sessao";
import { useToast } from "../lib/toast";
import { rotuloPerfil, type Perfil, type UsuarioLista } from "../lib/tipos";

export function Usuarios() {
  const { dados, erro, recarregar } = useApi<UsuarioLista[]>("/usuarios");
  const [editando, setEditando] = useState<UsuarioLista | "novo" | null>(null);

  return (
    <div className="w">
      <div className="cab">
        <h1>Usuários do sistema</h1>
        <button className="btn" onClick={() => setEditando("novo")}>
          + Novo usuário
        </button>
      </div>
      <div className="card rolagem">
        {erro && <div className="err">{erro}</div>}
        {!dados ? (
          <div className="vazio">Carregando…</div>
        ) : (
          <table className="tab">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Usuário</th>
                <th>Perfil</th>
                <th>Último acesso</th>
              </tr>
            </thead>
            <tbody>
              {dados.map((u) => (
                <tr key={u.id} className={`cl ${u.ativo ? "" : "cancelado"}`} onClick={() => setEditando(u)}>
                  <td>
                    <b>{u.nome}</b> {!u.ativo && <span className="tag">Inativo</span>}
                  </td>
                  <td>{u.login}</td>
                  <td>{rotuloPerfil[u.perfil]}</td>
                  <td className="pq">{dataHoraBR(u.ultimoAcesso) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mu pq">
        O administrador lança tudo e gerencia usuários. Quem lança despesas só altera as que lançou. Todos os perfis veem os lançamentos e os saldos.
      </p>
      {editando && (
        <Editor
          usuario={editando === "novo" ? null : editando}
          onFechar={() => setEditando(null)}
          onSalvo={() => {
            setEditando(null);
            recarregar();
          }}
        />
      )}
    </div>
  );
}

function Editor({ usuario, onFechar, onSalvo }: { usuario: UsuarioLista | null; onFechar: () => void; onSalvo: () => void }) {
  const { usuario: eu } = useSessao();
  const toast = useToast();
  const [v, setV] = useState({
    nome: usuario?.nome ?? "",
    login: usuario?.login ?? "",
    perfil: (usuario?.perfil ?? "tesoureiro") as Perfil,
    ativo: usuario?.ativo ?? true,
    senha: "",
  });
  const [erro, setErro] = useState("");
  const souEu = usuario?.id === eu?.id;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro("");
    try {
      if (usuario) {
        await api(`/usuarios/${usuario.id}`, { method: "PUT", body: { nome: v.nome, perfil: v.perfil, ativo: v.ativo } });
        if (v.senha) await api(`/usuarios/${usuario.id}/senha`, { body: { senha: v.senha } });
      } else {
        await api("/usuarios", { body: { nome: v.nome, login: v.login, perfil: v.perfil, senha: v.senha } });
      }
      toast("Usuário salvo.");
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  return (
    <Modal titulo={usuario ? "Editar usuário" : "Novo usuário"} onFechar={onFechar}>
      <form onSubmit={salvar}>
        <label htmlFor="u_nome">Nome</label>
        <input id="u_nome" type="text" value={v.nome} onChange={(e) => setV({ ...v, nome: e.target.value })} autoFocus />
        <label htmlFor="u_login">Usuário</label>
        <input id="u_login" type="text" autoCapitalize="none" value={v.login} disabled={!!usuario} onChange={(e) => setV({ ...v, login: e.target.value })} />
        <label htmlFor="u_perfil">Perfil</label>
        <select id="u_perfil" value={v.perfil} disabled={souEu} onChange={(e) => setV({ ...v, perfil: e.target.value as Perfil })}>
          {(Object.keys(rotuloPerfil) as Perfil[]).map((p) => (
            <option key={p} value={p}>
              {rotuloPerfil[p]}
            </option>
          ))}
        </select>
        <label htmlFor="u_senha">{usuario ? "Nova senha (deixe em branco para manter)" : "Senha inicial (mínimo 6 caracteres)"}</label>
        <input id="u_senha" type="password" autoComplete="new-password" value={v.senha} onChange={(e) => setV({ ...v, senha: e.target.value })} />
        {!souEu && <p className="dica">No próximo acesso, o sistema vai pedir que a pessoa crie a própria senha.</p>}
        {usuario && (
          <label className="ck">
            <input type="checkbox" checked={v.ativo} disabled={souEu} onChange={(e) => setV({ ...v, ativo: e.target.checked })} />
            <span>Ativo (pode entrar no sistema)</span>
          </label>
        )}
        <div className="err">{erro}</div>
        <div className="acoes" style={{ justifyContent: "flex-end", marginTop: 8 }}>
          <button type="button" className="btn s" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn">Salvar</button>
        </div>
      </form>
    </Modal>
  );
}
