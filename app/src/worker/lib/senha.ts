/**
 * Hash de senha com PBKDF2-SHA256 (Web Crypto, disponível nos Workers).
 * Formato: pbkdf2$sha256$<iterações>$<sal base64>$<hash base64>
 * 100.000 iterações é o máximo aceito pelo runtime dos Workers.
 */
const ITERACOES = 100_000;
const BYTES_HASH = 32;

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derivar(senha: string, sal: Uint8Array, iteracoes: number) {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes },
    chave,
    BYTES_HASH * 8,
  );
  return new Uint8Array(bits);
}

export async function gerarHashSenha(senha: string) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivar(senha, sal, ITERACOES);
  return `pbkdf2$sha256$${ITERACOES}$${b64(sal)}$${b64(hash)}`;
}

export async function verificarSenha(senha: string, armazenado: string) {
  const [alg, dig, it, salB64, hashB64] = armazenado.split("$");
  if (alg !== "pbkdf2" || dig !== "sha256" || !it || !salB64 || !hashB64) return false;
  const esperado = deB64(hashB64);
  const obtido = await derivar(senha, deB64(salB64), Number(it));
  if (obtido.length !== esperado.length) return false;
  let dif = 0;
  for (let i = 0; i < obtido.length; i++) dif |= obtido[i] ^ esperado[i];
  return dif === 0;
}

/** Hash fixo usado para gastar o mesmo tempo quando o e-mail não existe. */
let hashFalso: Promise<string> | null = null;
export function hashParaComparacaoFalsa() {
  hashFalso ??= gerarHashSenha("senha-inexistente-para-tempo-constante");
  return hashFalso;
}
