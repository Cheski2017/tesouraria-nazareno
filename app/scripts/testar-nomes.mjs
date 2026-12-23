// Garante que nomes de dizimistas/ofertantes não passam para os impressos. Uso: node scripts/testar-nomes.mjs
import { readFileSync } from "node:fs";
const h = readFileSync(new URL("../public/dashboard.html", import.meta.url), "utf8");
const descricaoPublica = new Function(h.slice(h.indexOf("const PALAVRAS_PUBLICAS"), h.indexOf("function movTableHtml(")) + "return descricaoPublica")();
const casos = [
  ["Dízimo", "DIZIMO PIX JOSE", "DIZIMO PIX"], ["Dízimo", "Dízimo pix josé da silva", "Dízimo pix"],
  ["Dízimo", "JOSE DIZIMO", "DIZIMO"], ["Dízimo", "DIZIMO DE MARIA PIX", "DIZIMO PIX"], ["Dízimo", "DIZIMO-PIX-ANA", "DIZIMO PIX"],
  ["Dízimo", "MARIA DO CARMO", "Dízimo"], ["Dízimo", "DIZIMO (JOÃO/ANA) NOVEMBRO", "DIZIMO"],
  ["Oferta", "PIX OFERTA FULANA", "PIX OFERTA"], ["Oferta", "OFERTA CULTO DE DOMINGO", "OFERTA CULTO DE DOMINGO"], ["Oferta", "OFERTA PARA PASTELADA", "OFERTA PARA PASTELADA"],
  ["Doação Cantina", "PIX DOAÇÃO FULANO BELTRANO", "PIX DOAÇÃO"], ["Ação Social/Doação", "ARRECADAÇÃO PARA DOAÇÃO", "ARRECADAÇÃO PARA DOAÇÃO"],
  ["Aluguel Recebido", "PIX PGTO ESPECTRO", "PIX PGTO ESPECTRO"],
];
let falhas = 0;
for (const [categoria, descricao, esperado] of casos) {
  const r = descricaoPublica({ categoria, descricao, entrada: 10, saida: 0 });
  if (r !== esperado) { falhas++; console.log("FALHOU", descricao, "→", r); }
}
if (descricaoPublica({ categoria: "Oferta", descricao: "OFERTA PREGADOR", entrada: 0, saida: 10 }) !== "OFERTA PREGADOR") falhas++;
console.log(falhas ? `${falhas} FALHA(S)` : `${casos.length + 1} casos ok`);
process.exitCode = falhas ? 1 : 0;
