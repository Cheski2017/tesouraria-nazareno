"""Lê as abas FECHAMENTO <MÊS> <ANO> da planilha e gera scripts/dados/planilha.json.

Data, valor e conta vêm das abas de fechamento; a categoria vem da aba Base.
Uso: python scripts/extrair.py "<planilha.xlsx>"
"""
import collections, datetime, json, pathlib, re, sys, warnings
import openpyxl

warnings.filterwarnings("ignore")
MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"]
# Datas digitadas errado na planilha, conferidas uma a uma.
DATAS = {
    ("FECHAMENTO JANEIRO 2026", "Banco", 35): "2026-01-20",
    ("FECHAMENTO ABRIL 2026", "Banco", 49): "2026-04-30",
    ("FECHAMENTO AGOSTO 2026", "Banco", 46): "2026-08-25",
    ("FECHAMENTO AGOSTO 2026", "Banco", 47): "2026-08-25",
    ("FECHAMENTO OUTUBRO 2026", "Banco", 9): "2026-10-03",
}

numero = lambda v: isinstance(v, (int, float))
cent = lambda v: round(v * 100) if numero(v) else 0
norm = lambda s: re.sub(r"\s+", " ", str(s or "")).strip().upper()

wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
base = collections.defaultdict(list)
for r in wb["Base"].iter_rows(min_row=2, values_only=True):
    if r[1]:
        base[r[1], r[2]].append([norm(r[4]), cent(r[6]), cent(r[7]), r[5]])

lancamentos, transf, saldos = [], collections.defaultdict(list), {}
for ano in (2025, 2026):
    for mes, nome in enumerate(MESES, 1):
        aba = f"FECHAMENTO {nome} {ano}"
        linhas = list(wb[aba].iter_rows(values_only=True))
        h = next(i for i, r in enumerate(linhas) if norm(r[0]) == "DATA")
        cab = [norm(x) for x in linhas[h]]
        inicios = [i for i, x in enumerate(cab) if x == "DATA"][:2]
        for conta, ini in zip(("Banco", "Dinheiro"), inicios):
            fim = next(i for i in range(ini, len(cab)) if cab[i].startswith("SALDO"))
            col = {cab[i].split()[0]: i for i in range(ini, fim + 1) if cab[i]}
            for n, r in enumerate(linhas[h + 1:], h + 2):
                if norm(r[0]).startswith(("TOTAL", "SALDO ANTERIOR (")):
                    break
                data, desc, saldo = r[ini], str(r[col["DESCRIÇÃO"]] or "").strip(), r[col["SALDO"]]
                if norm(desc).startswith("SALDO ANTERIOR"):
                    saldos.setdefault(f"{ano}-{mes:02}", {})[conta] = {"abre": cent(saldo)}
                    continue
                if not desc and not data:
                    continue
                ent, sai = cent(r[col["ENTRADA"]]), cent(r[col["SAIDA"]])
                tr = cent(r[col["TRANSF"]]) if "TRANSF" in col else 0
                saldos[f"{ano}-{mes:02}"][conta]["fecha"] = cent(saldo)
                dt = DATAS.get((aba, conta, n)) or data.strftime("%Y-%m-%d")
                assert dt.startswith(f"{ano}-{mes:02}"), (aba, conta, n, data)
                b = next(x for x in base[aba, conta] if x[:3] == [norm(desc), ent, sai])
                base[aba, conta].remove(b)
                origem = f"{aba}|{conta}|{n}"
                if b[3] == "Transferência Interna":
                    entra = ent > 0 or (tr and conta == "Banco")
                    transf[dt, ent + sai + tr].append((entra, conta, desc, origem))
                    continue
                assert (ent > 0) != (sai > 0) and not tr, (aba, conta, n)
                lancamentos.append(dict(data=dt, tipo="receita" if ent else "despesa", conta=conta, destino=None,
                                        categoria=b[3], descricao=desc, valor=ent or sai, origem=origem))

# Cada transferência aparece duas vezes na planilha (sai de uma conta, entra na outra): vira um lançamento só.
for (dt, valor), pernas in transf.items():
    saem, entram = [p for p in pernas if not p[0]], [p for p in pernas if p[0]]
    assert len(saem) == len(entram), (dt, valor, pernas)
    for s, e in zip(saem, entram):
        lancamentos.append(dict(data=dt, tipo="transferencia", conta=s[1], destino=e[1], categoria=None,
                                descricao=e[2], valor=valor, origem=e[3]))

lancamentos.sort(key=lambda l: l["data"])
saida = pathlib.Path(__file__).parent / "dados" / "planilha.json"
saida.parent.mkdir(exist_ok=True)
saida.write_text(json.dumps(dict(lancamentos=lancamentos, saldos=saldos), ensure_ascii=False), encoding="utf-8")
print(len(lancamentos), collections.Counter(l["tipo"] for l in lancamentos))
