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
  const [formVersao, setFormVersao] = useState(0);
  const [modo, setModo] = useState<"lista" | "tabela">(() => window.matchMedia("(min-width: 800px)").matches ? "tabela" : "lista");
  const { dados, erro, carregando, recarregar } = useApi<Mes>(`/lancamentos?mes=${mes}`);
  const apoio = useApi<Apoio>("/lancamentos/apoio");

  const podeLancar = usuario?.perfil !== "consulta" && !!dados && !dados.fechado && !carregando && !erro;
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
  const tipos: [Tipo | "", string][] = [["", "Todas"], ["receita", "Receitas"], ["despesa", "Despesas"], ["transferencia", "Transferências"]];
  const saldoTotal = dados?.saldos.reduce((a, s) => a + s.atual, 0) ?? 0;
  const resultado = total("receita") - total("despesa");
  const valorComSinal = (v: number) => `${v < 0 ? "−" : v > 0 ? "+" : ""}${reais(Math.abs(v))}`;
  const trocarMes = (novo: string) => { setEditando(null); setMes(novo); };
  const novoLancamento = () => setEditando("novo");

  return (
    <main className="w lancamentos-v2">
      <header className="lc-header">
        <div>
          <h1>Lançamentos</h1>
          <p>Gestão das movimentações financeiras</p>
        </div>
        {podeLancar && apoio.dados && (
          <button className="btn lc-novo" onClick={novoLancamento}>
            <span aria-hidden="true">＋</span> {soDespesas ? "Lançar despesa" : "Novo lançamento"}
          </button>
        )}
      </header>

      <div className="lc-periodo">
        <div className="lc-mes">
          <button className="btn s" aria-label="Mês anterior" disabled={mes <= "2025-01"} onClick={() => trocarMes(somarMes(mes, -1))}>‹</button>
          <h2>{mesLongo(mes)}</h2>
          <button className="btn s" aria-label="Próximo mês" onClick={() => trocarMes(somarMes(mes, 1))}>›</button>
        </div>
        {dados && !carregando && !erro && (
          <span className={`lc-status ${dados.fechado ? "fechado" : ""}`}>{dados.fechado ? "Mês fechado" : "Mês aberto"}</span>
        )}
        {dados && !carregando && !erro && (
          <Fechamento key={mes} mes={mes} dados={dados} admin={usuario?.perfil === "admin"} onMudou={recarregar} />
        )}
      </div>

      {(erro || apoio.erro) && <div className="err" role="alert">{erro || apoio.erro}</div>}
      {carregando && <div className="lc-loading" role="status">Atualizando movimentações…</div>}

      {dados && (
        <section className="lc-resumo" aria-label="Resumo financeiro do mês" aria-busy={carregando}>
          <div className="lc-saldo">
            <div className="lc-saldo-head"><span>Saldo total disponível</span><span className="lc-symbol" aria-hidden="true">R$</span></div>
            <strong className="lc-total">{reais(saldoTotal)}</strong>
            <div className="lc-contas">
              {dados.saldos.map((s) => (
                <div key={s.id}>
                  <span>{s.nome}</span><b>{reais(s.atual)}</b>
                  <small>Saldo inicial: {reais(s.anterior)}</small>
                </div>
              ))}
            </div>
          </div>
          <div className="lc-fluxos">
            <div className="lc-fluxo"><span className="lc-icon receita" aria-hidden="true">↙</span><div><span>Receitas do mês</span><b className="ent">{reais(total("receita"))}</b></div></div>
            <div className="lc-fluxo"><span className="lc-icon despesa" aria-hidden="true">↗</span><div><span>Despesas do mês</span><b className="sai">{reais(total("despesa"))}</b></div></div>
            <div className="lc-fluxo lc-resultado"><span>Resultado do mês</span><strong className={resultado < 0 ? "sai" : resultado > 0 ? "ent" : ""}>{valorComSinal(resultado)}</strong></div>
          </div>
        </section>
      )}

      <section className="lc-movimentos card" aria-label="Movimentações">
        <div className="lc-list-head">
          <div><h2>Movimentações</h2><small>{visiveis.length} de {todos.length} lançamentos</small></div>
          <div className="lc-view" role="group" aria-label="Modo de visualização">
            <button type="button" aria-pressed={modo === "lista"} onClick={() => setModo("lista")}>☰ Lista</button>
            <button type="button" aria-pressed={modo === "tabela"} onClick={() => setModo("tabela")}>▦ Tabela</button>
          </div>
        </div>
        <div className="lc-filtros">
          <div className="lc-search"><span aria-hidden="true">⌕</span><input type="search" placeholder="Buscar descrição ou categoria" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
          <select aria-label="Conta" value={conta} onChange={(e) => setConta(Number(e.target.value))}>
            <option value={0}>Todas as contas</option>
            {apoio.dados?.contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div className="lc-tipos" role="group" aria-label="Tipo de movimentação">
          {tipos.map(([id, rotulo]) => <button key={id} type="button" aria-pressed={tipo === id} onClick={() => setTipo(id)}>{rotulo}</button>)}
          {(busca || conta !== 0 || tipo !== (soDespesas ? "despesa" : "")) && (
            <button type="button" className="lc-limpar" onClick={() => { setBusca(""); setConta(0); setTipo(soDespesas ? "despesa" : ""); }}>Limpar filtros</button>
          )}
        </div>

        {dados && !carregando && !visiveis.length && <div className="vazio">{todos.length ? "Nada encontrado com esse filtro." : "Nenhum lançamento neste mês."}</div>}
        <div className={`lc-movs lc-${modo}`} aria-busy={carregando}>
          {modo === "tabela" && visiveis.length > 0 && (
            <div className="lc-colunas" aria-hidden="true"><span>Descrição</span><span>Categoria</span><span>Conta</span><span>Valor</span><span /></div>
          )}
          {dias.map((dia) => {
            const items = visiveis.filter((l) => l.data === dia);
            const liquido = items.reduce((sum, l) => sum + (l.tipo === "receita" ? l.valor : l.tipo === "despesa" ? -l.valor : 0), 0);
            return (
              <section className="lc-dia" key={dia}>
                <div className="lc-dia-head"><h3>{diaLongo(dia)}</h3><span title="Receitas menos despesas dos lançamentos exibidos; transferências não alteram o resultado." className={liquido < 0 ? "sai" : liquido > 0 ? "ent" : ""}>{valorComSinal(liquido)}</span></div>
                {items.map((l) => {
                  const categoria = l.tipo === "transferencia" ? "Transferência" : nomeCategoria(l.categoriaId);
                  const contaTexto = l.tipo === "transferencia" ? `${nomeConta(l.contaId)} → ${nomeConta(l.contaDestinoId)}` : nomeConta(l.contaId);
                  return (
                    <button key={l.id} className="lc-lanc" type="button" disabled={carregando || !!erro} onClick={() => setEditando(l)}>
                      <span className="lc-desc">
                        <span className={`lc-icon ${l.tipo}`} aria-hidden="true">{l.tipo === "receita" ? "↙" : l.tipo === "despesa" ? "↗" : "⇄"}</span>
                        <span className="lc-desc-text">
                          <b>{l.descricao}</b>
                          <small className="lc-list-meta">{categoria} · {contaTexto}</small>
                          {l.autor && <small>{l.autor}</small>}
                        </span>
                      </span>
                      <span className="lc-cat">{categoria}</span><span className="lc-conta">{contaTexto}</span>
                      <span className={`val ${l.tipo}`}>{l.tipo === "receita" ? "+" : l.tipo === "despesa" ? "−" : ""}{reais(l.valor)}</span>
                      <span className="lc-anexo">{l.anexos.length > 0 && <span title="Tem comprovante" aria-label="Tem comprovante">📎</span>}<span aria-hidden="true">›</span></span>
                    </button>
                  );
                })}
              </section>
            );
          })}
        </div>
      </section>

      {editando && apoio.dados && (
        <LancamentoForm
          key={formVersao}
          lancamento={editando === "novo" ? null : editando}
          mes={mes}
          soDespesas={soDespesas}
          somenteLeitura={editando !== "novo" && !podeEditar(editando)}
          apoio={apoio.dados}
          onFechar={() => setEditando(null)}
          onSalvo={(data, outro) => {
            if (outro && data?.slice(0, 7) === mes) {
              setEditando("novo");
              setFormVersao((v) => v + 1);
              recarregar();
            } else {
              setEditando(null);
              if (data && data.slice(0, 7) !== mes) setMes(data.slice(0, 7));
              else recarregar();
            }
            apoio.recarregar();
          }}
        />
      )}
    </main>
  );
}
