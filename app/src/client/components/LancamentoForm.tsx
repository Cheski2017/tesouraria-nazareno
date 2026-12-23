import { useState, type FormEvent } from "react";
import { MAXIMO_ANEXOS } from "../../shared/schemas";
import { api, enviarArquivo } from "../lib/api";
import { prepararArquivo } from "../lib/arquivo";
import { hojeISO, lerValor, reais } from "../lib/formato";
import { categoriasDoTipo, pareceTransferencia, sugerirCategoria } from "../lib/sugestao";
import type { Apoio, Lancamento, Tipo } from "../lib/tipos";
import { useToast } from "../lib/toast";
import { Comprovantes } from "./Comprovantes";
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
  /** Roselia e Almir: o formulário já abre em despesa, sem escolher o tipo. */
  soDespesas: boolean;
  somenteLeitura: boolean;
  onFechar: () => void;
  /** Recebe a data gravada, ou null quando foi excluído. */
  onSalvo: (data: string | null, outro?: boolean) => void;
};

export function LancamentoForm({ lancamento: l, mes, apoio, soDespesas, somenteLeitura, onFechar, onSalvo }: Props) {
  const toast = useToast();
  const hoje = hojeISO();
  const idConta = (nome: string) => apoio.contas.find((c) => c.nome === nome)?.id ?? apoio.contas[0].id;
  const [v, setV] = useState({
    tipo: l?.tipo ?? ((soDespesas ? "despesa" : "receita") as Tipo),
    data: l?.data ?? (hoje.startsWith(mes) ? hoje : `${mes}-01`),
    valor: l ? (l.valor / 100).toFixed(2).replace(".", ",") : "",
    descricao: l?.descricao ?? "",
    contaId: l?.contaId ?? idConta("Banco"),
    contaDestinoId: l?.contaDestinoId ?? idConta("Banco"),
  });
  // null = ainda não escolheu à mão, então vale a sugestão.
  const [escolhida, setEscolhida] = useState<number | null>(l?.categoriaId ?? null);
  // Preenchido quando o lançamento já foi gravado: se um anexo falhar, salvar de novo não duplica.
  const [idGravado, setIdGravado] = useState(l?.id ?? null);
  const [anexos, setAnexos] = useState(l?.anexos ?? []);
  const [novos, setNovos] = useState<File[]>([]);
  const [removidos, setRemovidos] = useState<string[]>([]);
  const [preparando, setPreparando] = useState(false);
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

  const enviar = async (acao: () => Promise<unknown>, msg: string, data: string | null, outro = false) => {
    setErro("");
    setEnviando(true);
    try {
      await acao();
      toast(msg);
      onSalvo(data, outro);
    } catch (e) {
      setErro((e as Error).message);
      setEnviando(false);
    }
  };

  const anexar = async (arquivos: File[]) => {
    setErro("");
    if (anexos.length + novos.length + arquivos.length > MAXIMO_ANEXOS) return setErro(`São no máximo ${MAXIMO_ANEXOS} comprovantes por lançamento.`);
    setPreparando(true);
    try {
      const prontos = await Promise.all(arquivos.map(prepararArquivo));
      setNovos((n) => [...n, ...prontos]);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setPreparando(false);
    }
  };

  /** Cada passo concluído sai da fila, então tentar de novo só refaz o que faltou. */
  const gravar = async (body: unknown) => {
    let id = idGravado;
    if (id) await api(`/lancamentos/${id}`, { method: "PUT", body });
    else {
      id = (await api<{ id: string }>("/lancamentos", { body })).id;
      setIdGravado(id);
    }
    for (const a of removidos) {
      await api(`/anexos/${a}`, { method: "DELETE" });
      setRemovidos((r) => r.filter((x) => x !== a));
    }
    for (const f of novos) {
      try {
        await enviarArquivo(`/lancamentos/${id}/anexos`, f);
      } catch (e) {
        throw new Error(`O lançamento foi salvo, mas o comprovante "${f.name}" não: ${(e as Error).message} Tente salvar de novo.`);
      }
      setNovos((n) => n.filter((x) => x !== f));
    }
  };

  const salvar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando || preparando || somenteLeitura) return;
    const outro = !l && v.data.startsWith(mes) && (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "outro";
    if (!valor) return setErro("Informe um valor válido, como 150,00.");
    if (!transf && !categoriaId) return setErro("Escolha a categoria.");
    const { tipo, data, descricao, contaId, contaDestinoId } = v;
    const body = { tipo, data, descricao, contaId, valor, ...(transf ? { contaDestinoId } : { categoriaId }) };
    enviar(
      () => gravar(body),
      l ? "Lançamento alterado." : `Lançado: ${reais(valor)}.`,
      data,
      outro,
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

  // Se o lançamento novo já foi gravado e só o anexo falhou, a lista precisa mostrar o que entrou.
  const fechar = () => { if (!enviando && !preparando) return !l && idGravado ? onSalvo(v.data) : onFechar(); };

  return (
    <Modal titulo={somenteLeitura ? "Lançamento" : l ? "Editar lançamento" : soDespesas ? "Nova despesa" : "Novo lançamento"} onFechar={fechar} lateral>
      <form onSubmit={salvar}>
        <fieldset disabled={somenteLeitura}>
          {!soDespesas && (
            <div className="abas" role="group" aria-label="Tipo">
              {TIPOS.map(([t, rotulo]) => (
                <button key={t} type="button" className={`${t} ${v.tipo === t ? "on" : ""}`} aria-pressed={v.tipo === t} onClick={() => mudarTipo(t)}>
                  {rotulo}
                </button>
              ))}
            </div>
          )}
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
          {!transf && !soDespesas && !somenteLeitura && pareceTransferencia(apoio, v.descricao) && (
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
                  {categoriasDoTipo(apoio, v.tipo, categoriaId).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </fieldset>
        <Comprovantes
          anexos={anexos}
          novos={novos}
          preparando={preparando}
          somenteLeitura={somenteLeitura}
          onAnexar={anexar}
          onTirarNovo={(f) => setNovos(novos.filter((x) => x !== f))}
          onRemover={(id) => {
            setAnexos(anexos.filter((a) => a.id !== id));
            setRemovidos([...removidos, id]);
          }}
        />
        <div className="err" role="alert">
          {erro}
        </div>
        <div className="acoes fim">
          {l &&
            !somenteLeitura &&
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
          <button type="button" className="btn s" onClick={fechar}>
            {somenteLeitura || (!l && idGravado) ? "Fechar" : "Cancelar"}
          </button>
          {!somenteLeitura && (
            <button type="submit" className="btn" disabled={enviando || preparando}>
              {enviando ? "Salvando…" : "Salvar"}
            </button>
          )}
          {!somenteLeitura && !l && v.data.startsWith(mes) && (
            <button type="submit" value="outro" className="btn s salvar-outro" disabled={enviando || preparando}>Salvar e lançar outro</button>
          )}
        </div>
      </form>
    </Modal>
  );
}
