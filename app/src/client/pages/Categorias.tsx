import { useState, type FormEvent } from "react";
import { Modal } from "../components/Modal";
import { api, useApi } from "../lib/api";
import { lerValor, reais, semAcento } from "../lib/formato";
import type { CategoriaLista } from "../lib/tipos";
import { useToast } from "../lib/toast";

const usos = (c: CategoriaLista) =>
  [c.despesas && `${c.despesas} ${c.despesas === 1 ? "despesa" : "despesas"}`, c.receitas && `${c.receitas} ${c.receitas === 1 ? "receita" : "receitas"}`]
    .filter(Boolean)
    .join(" · ") || "Sem lançamentos";

export function Categorias() {
  const { dados, erro, recarregar } = useApi<CategoriaLista[]>("/categorias");
  const [editando, setEditando] = useState<CategoriaLista | "nova" | null>(null);
  const [busca, setBusca] = useState("");
  const termo = semAcento(busca);

  return (
    <div className="w com-acao">
      <div className="cab">
        <h1>Categorias</h1>
        <button className="btn" onClick={() => setEditando("nova")}>
          + Nova categoria
        </button>
      </div>
      <div className="filtros">
        <input type="search" placeholder="Buscar categoria" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      {erro && <div className="err">{erro}</div>}
      {!dados && !erro && <div className="vazio">Carregando…</div>}
      <div className="card lista">
        {dados
          ?.filter((c) => semAcento(c.nome).includes(termo))
          .map((c) => (
            <button key={c.id} className="lanc" onClick={() => setEditando(c)}>
              <span className="txt">
                <b>{c.nome}</b>
                <small>{usos(c)}</small>
              </span>
              {!c.ativo && <span className="tag">Inativa</span>}
              {c.essencial && <span className="tag ok">Essencial{c.valorReferencia ? ` · ${reais(c.valorReferencia)}` : ""}</span>}
            </button>
          ))}
      </div>
      {editando && dados && (
        <Editor
          categoria={editando === "nova" ? null : editando}
          todas={dados}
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

type Props = { categoria: CategoriaLista | null; todas: CategoriaLista[]; onFechar: () => void; onSalvo: () => void };

function Editor({ categoria: c, todas, onFechar, onSalvo }: Props) {
  const toast = useToast();
  const [v, setV] = useState({
    nome: c?.nome ?? "",
    essencial: c?.essencial ?? false,
    valor: c?.valorReferencia ? (c.valorReferencia / 100).toFixed(2).replace(".", ",") : "",
    ativo: c?.ativo ?? true,
  });
  const [destinoId, setDestinoId] = useState(0);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const destino = todas.find((x) => x.id === destinoId);

  const enviar = async (acao: () => Promise<unknown>, msg: string) => {
    setErro("");
    setEnviando(true);
    try {
      await acao();
      toast(msg);
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setEnviando(false);
    }
  };

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    const valorReferencia = v.essencial && v.valor.trim() ? lerValor(v.valor) : null;
    if (v.essencial && v.valor.trim() && !valorReferencia) return setErro("Informe um valor válido, como 150,00.");
    const body = { nome: v.nome, essencial: v.essencial, valorReferencia, ativo: v.ativo };
    enviar(() => (c ? api(`/categorias/${c.id}`, { method: "PUT", body }) : api("/categorias", { body })), "Categoria salva.");
  };

  return (
    <Modal titulo={c ? "Editar categoria" : "Nova categoria"} onFechar={onFechar}>
      <form onSubmit={salvar}>
        <label htmlFor="c_nome">Nome</label>
        <input id="c_nome" type="text" maxLength={80} value={v.nome} onChange={(e) => setV({ ...v, nome: e.target.value })} autoFocus={!c} />
        <label className="ck">
          <input type="checkbox" checked={v.essencial} onChange={(e) => setV({ ...v, essencial: e.target.checked })} />
          <span>Custo essencial (todo mês tem)</span>
        </label>
        {v.essencial && (
          <>
            <label htmlFor="c_valor">Valor aproximado por mês (R$)</label>
            <input id="c_valor" type="text" inputMode="decimal" placeholder="0,00" value={v.valor} onChange={(e) => setV({ ...v, valor: e.target.value })} />
          </>
        )}
        {c && (
          <label className="ck">
            <input type="checkbox" checked={v.ativo} onChange={(e) => setV({ ...v, ativo: e.target.checked })} />
            <span>Ativa (aparece nos novos lançamentos)</span>
          </label>
        )}
        <div className="err" role="alert">
          {erro}
        </div>
        <div className="acoes fim">
          <span className="esp" />
          <button type="button" className="btn s" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn" disabled={enviando}>
            Salvar
          </button>
        </div>
      </form>
      {c && (
        <div className="juntar">
          <label htmlFor="c_destino">Juntar com outra categoria</label>
          <select id="c_destino" value={destinoId} onChange={(e) => setDestinoId(Number(e.target.value))}>
            <option value={0}>Escolha…</option>
            {todas
              .filter((x) => x.id !== c.id)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
          </select>
          {destino && (
            <>
              <p className="dica">
                Os lançamentos de "{c.nome}" ({usos(c).toLowerCase()}) passam para "{destino.nome}", e "{c.nome}" deixa de existir. Os valores e saldos não mudam.
              </p>
              <button
                type="button"
                className="btn d"
                disabled={enviando}
                onClick={() => enviar(() => api(`/categorias/${c.id}/juntar`, { body: { destinoId } }), `Tudo agora está em "${destino.nome}".`)}
              >
                Juntar em "{destino.nome}"
              </button>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
