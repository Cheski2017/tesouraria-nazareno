import { semAcento } from "./formato";
import type { Apoio, Tipo } from "./tipos";

/** Categoria sugerida: primeiro o que já foi usado na mesma descrição, depois as regras. */
export function sugerirCategoria(apoio: Apoio, tipo: Tipo, descricao: string, valor: number | null): number | null {
  const d = semAcento(descricao);
  if (!d || tipo === "transferencia") return null;
  const usada = apoio.usadas.find((u) => u.tipo === tipo && semAcento(u.descricao) === d);
  if (usada) return usada.categoriaId;
  const regra = apoio.regras.find(
    (r) => r.tipo === tipo && d.includes(semAcento(r.contem)) && (r.valorMaximo === null || (valor ?? 0) <= r.valorMaximo),
  );
  return regra?.categoriaId ?? null;
}

export function pareceTransferencia(apoio: Apoio, descricao: string) {
  const d = semAcento(descricao);
  return apoio.regras.some((r) => r.tipo === "transferencia" && d.includes(semAcento(r.contem)));
}
