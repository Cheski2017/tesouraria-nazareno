import { TAMANHO_MAXIMO_ANEXO } from "../../shared/schemas";

const LADO_MAXIMO = 1800;

/** Reduz a foto do celular (de vários MB para poucas centenas de KB) antes de enviar. PDF vai como está. */
export async function prepararArquivo(f: File): Promise<File> {
  if (f.type === "application/pdf") {
    if (f.size > TAMANHO_MAXIMO_ANEXO) throw new Error(`"${f.name}" passa do limite de 4 MB.`);
    return f;
  }
  if (!f.type.startsWith("image/")) throw new Error(`"${f.name}" não é imagem nem PDF.`);
  try {
    const img = await createImageBitmap(f);
    const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
    const tela = document.createElement("canvas");
    tela.width = Math.round(img.width * escala);
    tela.height = Math.round(img.height * escala);
    const ctx = tela.getContext("2d")!;
    ctx.fillStyle = "#fff"; // fundo dos PNGs transparentes
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    img.close();
    const blob = await new Promise<Blob | null>((r) => tela.toBlob(r, "image/jpeg", 0.8));
    if (!blob) throw new Error();
    return new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    throw new Error(`Não consegui ler a imagem "${f.name}". Tente enviar em JPG ou PDF.`);
  }
}
