/** Data/hora ISO → "18/12/2026 14:05" no fuso local. */
export const dataHoraBR = (d?: string | null) =>
  d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";

/** Hoje no fuso local, formato ISO (yyyy-mm-dd). */
export const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

/** Centavos → "R$ 1.234,56" */
export const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** "1.234,56", "1234,5", "1234.56" ou "1.234" → centavos; null se não for um valor. */
export function lerValor(t: string): number | null {
  let s = t.replace(/R\$|\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null;
}

/** "2026-12-06" → "domingo, 6 de dezembro" */
export const diaLongo = (d: string) =>
  new Date(`${d}T12:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

/** "2026-12" → "dezembro de 2026" */
export const mesLongo = (m: string) => new Date(`${m}-01T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

export function somarMes(m: string, n: number) {
  const [a, b] = m.split("-").map(Number);
  const t = a * 12 + b - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
