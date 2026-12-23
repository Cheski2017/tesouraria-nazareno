import { semAcento } from "./formato";
import type { Apoio, Tipo } from "./tipos";

/** Categoria sugerida: primeiro o que já foi usado na mesma descrição, depois as regras. */
export function sugerirCategoria(apoio: Apoio, tipo: Tipo, descricao: string, valor: number | null): number | null {
  const d = semAcento(descricao);
  if (!d || tipo === "transferencia") return null;
  const ativa = (id: number | null) => apoio.categorias.some((c) => c.id === id && c.ativo);
  const usada = apoio.usadas.find((u) => ativa(u.categoriaId) && u.tipo === tipo && semAcento(u.descricao) === d);
  if (usada) return usada.categoriaId;
  const regra = apoio.regras.find(
    (r) => ativa(r.categoriaId) && r.tipo === tipo && d.includes(semAcento(r.contem)) && (r.valorMaximo === null || (valor ?? 0) <= r.valorMaximo),
  );
  return regra?.categoriaId ?? null;
}

/** Esconde as inativas e as que só foram usadas no outro tipo (ex.: Dízimo numa despesa). */
export function categoriasDoTipo(apoio: Apoio, tipo: Tipo, atual: number | null) {
  const usos = (id: number) => apoio.usadas.filter((u) => u.categoriaId === id);
  return apoio.categorias.filter((c) => c.id === atual || (c.ativo && (!usos(c.id).length || usos(c.id).some((u) => u.tipo === tipo))));
}

export function pareceTransferencia(apoio: Apoio, descricao: string) {
  const d = semAcento(descricao);
  return apoio.regras.some((r) => r.tipo === "transferencia" && d.includes(semAcento(r.contem)));
}
