// Piezas para que cada pantalla quepa en la ventana sin scroll (principio de diseño de CLAUDE.md).
// Las usan Notas, la Agenda, el Profesor IA y la Biblioteca.
import { useEffect, useLayoutEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/*
 * Principio de diseño: en ordenador e iPad la pantalla no hace scroll. Lo que no
 * cabe se reparte en pestañas o páginas. Esta consulta tiene que coincidir con la
 * de grades.css (main.fit-screen). En móvil, o en ventanas muy bajas, se usa scroll.
 */
export const FIT_QUERY = '(min-width: 761px) and (min-height: 560px)';

/** true si la pantalla se reparte sin scroll (ordenador e iPad). */
export function useFitScreen(): boolean {
  const [fit, setFit] = useState(() => typeof window !== 'undefined' && window.matchMedia(FIT_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(FIT_QUERY);
    const update = () => setFit(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return fit;
}

/** Tamaño de un elemento, actualizado al cambiar la ventana. Se usa como ref={...}. */
export function useElementSize<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!node) return;
    const update = () => {
      const width = Math.floor(node.clientWidth);
      const height = Math.floor(node.clientHeight);
      setSize(old => (old.width === width && old.height === height ? old : { width, height }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [setNode, size] as const;
}

/** Cuántos elementos de un tamaño mínimo caben en un espacio, como mínimo 1. */
export function fitCount(space: number, itemSize: number, gap: number): number {
  return Math.max(1, Math.floor((space + gap) / (itemSize + gap)));
}

/** Página actual de una lista paginada. Si cambia el tamaño, se queda en una página que existe. */
export function usePages(total: number, perPage: number) {
  const [wanted, setPage] = useState(0);
  const size = Math.max(1, perPage);
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(wanted, pages - 1);
  return { page, pages, setPage, start: page * size, end: page * size + size };
}

/** "‹ 1 de 3 ›". No se ve si todo cabe en una página. */
export function Pager({ page, pages, onChange, label }: { page: number; pages: number; onChange: (page: number) => void; label: string }) {
  if (pages <= 1) return null;
  return (
    <div className="grades-pager" role="group" aria-label={label}>
      <button type="button" className="icon-button" aria-label="Página anterior" disabled={page === 0} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={17} />
      </button>
      <span aria-live="polite">
        {page + 1} de {pages}
      </span>
      <button type="button" className="icon-button" aria-label="Página siguiente" disabled={page >= pages - 1} onClick={() => onChange(page + 1)}>
        <ChevronRight size={17} />
      </button>
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="segmented grades-tabs" role="tablist" aria-label={label}>
      {tabs.map(tab => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          className={tab.id === value ? 'selected' : ''}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
