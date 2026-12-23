import type { Anexo } from "../lib/tipos";

type Props = {
  anexos: Anexo[];
  novos: File[];
  preparando: boolean;
  somenteLeitura: boolean;
  onAnexar: (arquivos: File[]) => void;
  onTirarNovo: (f: File) => void;
  onRemover: (id: string) => void;
};

export function Comprovantes({ anexos, novos, preparando, somenteLeitura, onAnexar, onTirarNovo, onRemover }: Props) {
  const tirar = (nome: string, acao: () => void) =>
    !somenteLeitura && (
      <button type="button" className="btn s sm" aria-label={`Remover ${nome}`} onClick={acao}>
        Remover
      </button>
    );
  return (
    <div className="comp">
      <span className="rot">Comprovantes</span>
      {anexos.map((a) => (
        <div className="arq" key={a.id}>
          <a href={`/api/anexos/${a.id}`} target="_blank" rel="noopener">
            {a.tipo === "application/pdf" ? "📄" : "🖼️"} {a.nome}
          </a>
          {tirar(a.nome, () => onRemover(a.id))}
        </div>
      ))}
      {novos.map((f, i) => (
        <div className="arq" key={`${f.name}${i}`}>
          <span>
            {f.type === "application/pdf" ? "📄" : "🖼️"} {f.name} <small className="mu">({Math.max(1, Math.round(f.size / 1024))} KB)</small>
          </span>
          {tirar(f.name, () => onTirarNovo(f))}
        </div>
      ))}
      {somenteLeitura ? (
        !anexos.length && <span className="mu pq">Nenhum comprovante.</span>
      ) : (
        <label className="btn s anexar">
          {preparando ? "Preparando…" : "📎 Anexar foto ou PDF"}
          <input
            type="file"
            accept="image/*,application/pdf"
            multiple
            disabled={preparando}
            onChange={(e) => {
              onAnexar([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}
