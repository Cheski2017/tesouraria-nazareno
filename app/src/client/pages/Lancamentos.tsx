import { useState } from "react";
import { Fechamento } from "../components/Fechamento";
import { LancamentoForm } from "../components/LancamentoForm";
import { useApi } from "../lib/api";
import { diaLongo, hojeISO, mesLongo, reais, semAcento, somarMes } from "../lib/formato";
import { useSessao } from "../lib/sessao";
import type { Apoio, Lancamento, Mes, Tipo } from "../lib/tipos";

export function Lancamentos() {
  const { usuario } = useSessao();
  const [mes, setMes] = useState(hojeISO().slice(0, 7));
  const [busca, setBusca] = useState("");
  const [conta, setConta] = useState(0);
  const soDespesas = usuario?.perfil === "tesoureiro";
  const [tipo, setTipo] = useState<Tipo | "">(soDespesas ? "despesa" : "");
  const [editando, setEditando] = useState<Lancamento | "novo" | null>(null);
  const { dados, erro, carregando, recarregar } = useApi<Mes>(`/lancamentos?mes=${mes}`);
  const apoio = useApi<Apoio>("/lancamentos/apoio");

  const podeLancar = usuario?.perfil !== "consulta" && !!dados && !dados.fechado;
  const podeEditar = (l: Lancamento) =>
    podeLancar && (usuario?.perfil === "admin" || (l.tipo === "despesa" && l.criadoPor === usuario?.id));
  const nomeConta = (id: number | null) => apoio.dados?.contas.find((c) => c.id === id)?.nome ?? "";
  const nomeCategoria = (id: number | null) => apoio.dados?.categorias.find((c) => c.id === id)?.nome ?? "Sem categoria";

  const todos = dados?.lancamentos ?? [];
  const total = (tipo: string) => todos.reduce((s, l) => s + (l.tipo === tipo ? l.valor : 0), 0);
  const termo = semAcento(busca);
  const visiveis = todos.filter(
    (l) =>
      (!tipo || l.tipo === tipo) &&
      (!conta || l.contaId === conta || l.contaDestinoId === conta) &&
      (!termo || semAcento(`${l.descricao} ${l.categoriaId ? nomeCategoria(l.categoriaId) : "transferência"}`).includes(termo)),
  );
  const dias = [...new Set(visiveis.map((l) => l.data))];

  return (
    <div className="w com-acao">
      <div className="mes">
        <button className="btn s" aria-label="Mês anterior" disabled={mes <= "2025-01"} onClick={() => setMes(somarMes(mes, -1))}>
          ‹
        </button>
        <h1>{mesLongo(mes)}</h1>
        <button className="btn s" aria-label="Próximo mês" onClick={() => setMes(somarMes(mes, 1))}>
          ›
        </button>
      </div>

      {(erro || apoio.erro) && <div className="err">{erro || apoio.erro}</div>}

      {dados && (
        <div className="saldos">
          {dados.saldos.map((s) => (
            <div className="card" key={s.id}>
              <span>{s.nome}</span>
              <b>{reais(s.atual)}</b>
              <small>começou com {reais(s.anterior)}</small>
            </div>
          ))}
          <div className="card total">
            <span>Saldo total</span>
            <b>{reais(dados.saldos.reduce((a, s) => a + s.atual, 0))}</b>
            <small>
              <i className="ent">+{reais(total("receita"))}</i> <i className="sai">−{reais(total("despesa"))}</i>
            </small>
          </div>
        </div>
      )}

      {dados && !carregando && <Fechamento key={mes} mes={mes} dados={dados} admin={usuario?.perfil === "admin"} onMudou={recarregar} />}

      <div className="filtros">
        <input type="search" placeholder="Buscar descrição ou categoria" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo | "")}>
          <option value="">Todos os tipos</option>
          <option value="receita">Receitas</option>
          <option value="despesa">Despesas</option>
          <option value="transferencia">Transferências</option>
        </select>
        <select aria-label="Conta" value={conta} onChange={(e) => setConta(Number(e.target.value))}>
          <option value={0}>Todas as contas</option>
          {apoio.dados?.contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>

      {carregando && !dados && <div className="vazio">Carregando…</div>}
      {dados && !visiveis.length && <div className="vazio">{todos.length ? "Nada encontrado com esse filtro." : "Nenhum lançamento neste mês."}</div>}

      {dias.map((dia) => (
        <section key={dia}>
          <h2>{diaLongo(dia)}</h2>
          <div className="card lista">
            {visiveis
              .filter((l) => l.data === dia)
              .map((l) => (
                <button key={l.id} className="lanc" onClick={() => setEditando(l)}>
                  <span className="txt">
                    <b>{l.descricao}</b>
                    <small>
                      {l.anexos.length > 0 && <span title="Tem comprovante">📎 </span>}
                      {l.tipo === "transferencia"
                        ? `Transferência · ${nomeConta(l.contaId)} → ${nomeConta(l.contaDestinoId)}`
                        : `${nomeCategoria(l.categoriaId)} · ${nomeConta(l.contaId)}`}
                      {l.autor && ` · ${l.autor}`}
                    </small>
                  </span>
                  <span className={`val ${l.tipo}`}>
                    {l.tipo === "receita" ? "+" : l.tipo === "despesa" ? "−" : ""}
                    {reais(l.valor)}
                  </span>
                </button>
              ))}
          </div>
        </section>
      ))}

      {podeLancar && apoio.dados && (
        <button className="btn novo" onClick={() => setEditando("novo")}>
          {soDespesas ? "+ Lançar despesa" : "+ Novo lançamento"}
        </button>
      )}
      {editando && apoio.dados && (
        <LancamentoForm
          lancamento={editando === "novo" ? null : editando}
          mes={mes}
          soDespesas={soDespesas}
          somenteLeitura={editando !== "novo" && !podeEditar(editando)}
          apoio={apoio.dados}
          onFechar={() => setEditando(null)}
          onSalvo={(data) => {
            setEditando(null);
            if (data && data.slice(0, 7) !== mes) setMes(data.slice(0, 7));
            else recarregar();
            apoio.recarregar();
          }}
        />
      )}
    </div>
  );
}
