import { useEffect, type ReactNode } from "react";

export function Modal({ titulo, onFechar, children, lateral = false }: { titulo: string; onFechar: () => void; children: ReactNode; lateral?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);
  return (
    <div className={`modal-fundo ${lateral ? "modal-lateral" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal-cab"><h3>{titulo}</h3>{lateral && <button type="button" className="btn s sm" aria-label="Fechar janela" onClick={onFechar}>×</button>}</div>
        {children}
      </div>
    </div>
  );
}
