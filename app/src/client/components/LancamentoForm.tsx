import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { hojeISO, lerValor, reais } from "../lib/formato";
import { pareceTransferencia, sugerirCategoria } from "../lib/sugestao";
import type { Apoio, Lancamento, Tipo } from "../lib/tipos";
import { useToast } from "../lib/toast";
import { Modal } from "./Modal";

const TIPOS: [Tipo, string][] = [
  ["receita", "Receita"],
  ["despesa", "Despesa"],
  ["transferencia", "Transferência"],
];

type Props = {
  lancamento: Lancamento | null;
  mes: string;
  apoio: Apoio;
  onFechar: () => void;
  /** Recebe a data gravada, ou null quando foi excluído. */
  onSalvo: (data: string | null) => void;
};

export function LancamentoForm({ lancamento: l, mes, apoio, onFechar, onSalvo }: Props) {
  const toast = useToast();
  const hoje = hojeISO();
  const idConta = (nome: string) => apoio.contas.find((c) => c.nome === nome)?.id ?? apoio.contas[0].id;
  const [v, setV] = useState({
    tipo: l?.tipo ?? ("receita" as Tipo),
    data: l?.data ?? (hoje.startsWith(mes) ? hoje : `${mes}-01`),
    valor: l ? (l.valor / 100).toFixed(2).replace(".", ",") : "",
    descricao: l?.descricao ?? "",
    contaId: l?.contaId ?? idConta("Banco"),
    contaDestinoId: l?.contaDestinoId ?? idConta("Banco"),
  });
  // null = ainda não escolheu à mão, então vale a sugestão.
  const [escolhida, setEscolhida] = useState<number | null>(l?.categoriaId ?? null);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const valor = lerValor(v.valor);
  const sugerida = sugerirCategoria(apoio, v.tipo, v.descricao, valor);
  const categoriaId = escolhida ?? sugerida;
  const transf = v.tipo === "transferencia";

  const mudarTipo = (tipo: Tipo) => {
    setEscolhida(null);
    // Transferência quase sempre é depósito do envelope: sai do Dinheiro e entra no Banco.
    setV({ ...v, tipo, ...(tipo === "transferencia" ? { contaId: idConta("Dinheiro"), contaDestinoId: idConta("Banco") } : {}) });
  };

  const enviar = async (acao: () => Promise<unknown>, msg: string, data: string | null) => {
    setErro("");
    setEnviando(true);
    try {
      await acao();
      toast(msg);
      onSalvo(data);
    } catch (e) {
      setErro((e as Error).message);
      setEnviando(false);
    }
  };

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    if (!valor) return setErro("Informe um valor válido, como 150,00.");
    if (!transf && !categoriaId) return setErro("Escolha a categoria.");
    const { tipo, data, descricao, contaId, contaDestinoId } = v;
    const body = { tipo, data, descricao, contaId, valor, ...(transf ? { contaDestinoId } : { categoriaId }) };
    enviar(
      () => (l ? api(`/lancamentos/${l.id}`, { method: "PUT", body }) : api("/lancamentos", { body })),
      l ? "Lançamento alterado." : `Lançado: ${reais(valor)}.`,
      data,
    );
  };

  const selecao = (id: string, rotulo: string, campo: "contaId" | "contaDestinoId") => (
    <div>
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} value={v[campo]} onChange={(e) => setV({ ...v, [campo]: Number(e.target.value) })}>
        {apoio.contas.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <Modal titulo={l ? "Editar lançamento" : "Novo lançamento"} onFechar={onFechar}>
      <form onSubmit={salvar}>
        <div className="abas" role="group" aria-label="Tipo">
          {TIPOS.map(([t, rotulo]) => (
            <button key={t} type="button" className={`${t} ${v.tipo === t ? "on" : ""}`} aria-pressed={v.tipo === t} onClick={() => mudarTipo(t)}>
              {rotulo}
            </button>
          ))}
        </div>
        <div className="g2">
          <div>
            <label htmlFor="l_valor">Valor (R$)</label>
            <input
              id="l_valor"
              className="grande"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              autoComplete="off"
              autoFocus={!l}
              value={v.valor}
              onChange={(e) => setV({ ...v, valor: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="l_data">Data</label>
            <input id="l_data" type="date" required min="2025-01-01" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} />
          </div>
        </div>
        <label htmlFor="l_desc">Descrição</label>
        <input id="l_desc" type="text" maxLength={200} autoComplete="off" value={v.descricao} onChange={(e) => setV({ ...v, descricao: e.target.value })} />
        {!transf && pareceTransferencia(apoio, v.descricao) && (
          <p className="dica">
            Parece depósito de dinheiro no banco.{" "}
            <button type="button" className="lnk" onClick={() => mudarTipo("transferencia")}>
              Mudar para transferência
            </button>
          </p>
        )}
        {transf ? (
          <div className="g2">
            {selecao("l_conta", "Sai de", "contaId")}
            {selecao("l_destino", "Entra em", "contaDestinoId")}
          </div>
        ) : (
          <div className="g2">
            {selecao("l_conta", "Conta", "contaId")}
            <div>
              <label htmlFor="l_cat">Categoria{!escolhida && sugerida ? " (sugerida)" : ""}</label>
              <select id="l_cat" value={categoriaId ?? ""} onChange={(e) => setEscolhida(Number(e.target.value) || null)}>
                <option value="">Escolha…</option>
                {apoio.categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <div className="err" role="alert">
          {erro}
        </div>
        <div className="acoes fim">
          {l &&
            (confirmando ? (
              <button
                type="button"
                className="btn d"
                disabled={enviando}
                onClick={() => enviar(() => api(`/lancamentos/${l.id}`, { method: "DELETE" }), "Lançamento excluído.", null)}
              >
                Confirmar exclusão
              </button>
            ) : (
              <button type="button" className="btn d" onClick={() => setConfirmando(true)}>
                Excluir
              </button>
            ))}
          <span className="esp" />
          <button type="button" className="btn s" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn" disabled={enviando}>
            {enviando ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
