import { useState } from "react";
import { api } from "../lib/api";
import { dataHoraBR, hojeISO, mesLongo, reais, somarMes } from "../lib/formato";
import type { Mes } from "../lib/tipos";
import { Modal } from "./Modal";

/** Aviso de mês fechado e, para o administrador, os botões de fechar e reabrir. */
export function Fechamento({ mes, dados, admin, onMudou }: { mes: string; dados: Mes; admin: boolean; onMudou: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const ultimo = dados.ultimoFechamento;
  const ultimoMes = ultimo?.mes ?? "";
  const ehUltimo = ultimoMes === mes;
  const anterior = dados.fechamentoAnterior;
  const saldo = (nome: string) => dados.saldos.find((s) => s.nome === nome)!.atual;

  async function confirmar() {
    setErro("");
    setEnviando(true);
    try {
      if (dados.fechado) await api(`/fechamentos/${mes}`, { method: "DELETE" });
      else await api(`/fechamentos/${mes}`, { body: { saldoBanco: saldo("Banco"), saldoDinheiro: saldo("Dinheiro") } });
      setAberto(false);
      onMudou();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const primeiroReaberto = anterior ? somarMes(anterior, 1) : "2025-01";
  const primeiroFechado = ultimoMes ? somarMes(ultimoMes, 1) : "2025-01";
  const abrir = () => {
    setErro("");
    setAberto(true);
  };

  return (
    <>
      {dados.fechado ? (
        <div className="ban fech">
          <span>
            <b>🔒 Mês fechado.</b> Os lançamentos não podem ser alterados.
            {ehUltimo && ultimo && ` Fechado em ${dataHoraBR(ultimo.em)}${ultimo.por ? ` por ${ultimo.por}` : ""}.`}
            {admin && !ehUltimo && ` Para reabrir, comece por ${mesLongo(ultimoMes)}, o último mês fechado.`}
          </span>
          {admin && ehUltimo && (
            <button className="btn s sm" onClick={abrir}>
              Reabrir mês
            </button>
          )}
        </div>
      ) : (
        admin &&
        mes <= hojeISO().slice(0, 7) && (
          <div className="fech direita">
            <button className="btn s sm" onClick={abrir}>
              🔒 Fechar mês
            </button>
          </div>
        )
      )}

      {aberto && (
        <Modal titulo={`${dados.fechado ? "Reabrir" : "Fechar"} ${mesLongo(mes)}`} onFechar={() => setAberto(false)}>
          {dados.fechado ? (
            <p>
              {primeiroReaberto === mes
                ? "Os lançamentos deste mês poderão ser alterados de novo."
                : `Todos os meses de ${mesLongo(primeiroReaberto)} a ${mesLongo(mes)} poderão ser alterados de novo.`}
            </p>
          ) : (
            <>
              <p>Confira se estes saldos batem com o extrato do banco e com o dinheiro em caixa no fim do mês:</p>
              <div className="dt">
                <span>Banco</span>
                <b>{reais(saldo("Banco"))}</b>
                <span>Dinheiro</span>
                <b>{reais(saldo("Dinheiro"))}</b>
                <span>Total</span>
                <b>{reais(saldo("Banco") + saldo("Dinheiro"))}</b>
              </div>
              <p>
                {primeiroFechado === mes
                  ? "Depois de fechado, ninguém altera os lançamentos deste mês."
                  : `Os meses anteriores ainda abertos também serão fechados: de ${mesLongo(primeiroFechado)} a ${mesLongo(mes)}, ninguém altera mais nada.`}{" "}
                Você pode reabrir quando precisar.
              </p>
              {mes === hojeISO().slice(0, 7) && <div className="ban">Este mês ainda não terminou. Depois de fechar, não dá para lançar mais nada nele.</div>}
            </>
          )}
          {erro && <div className="err">{erro}</div>}
          <div className="acoes fim">
            <button className="btn" disabled={enviando} onClick={confirmar}>
              {dados.fechado ? "Reabrir" : "Fechar mês"}
            </button>
            <button className="btn s" onClick={() => setAberto(false)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
