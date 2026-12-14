// Piezas pequeñas compartidas por la sección Notas.
import { useEffect, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { RetakePolicy } from '../lib/grades-math';

import { formatGrade } from '../lib/grades-format';

export { TERM_NAMES, formatGrade, formatNeeded, formatNumber } from '../lib/grades-format';

export type Mutate = (body: Record<string, unknown>) => Promise<boolean>;

export const POLICY_NAMES: Record<RetakePolicy, string> = {
  la_mas_alta: 'Se queda la nota más alta',
  sustituye: 'La recuperación sustituye a tu nota',
  maximo_5: 'La recuperación cuenta como máximo un 5',
};

export const POLICY_TEXT: Record<RetakePolicy, string> = {
  la_mas_alta: 'Cuenta la más alta entre tu nota y la de la recuperación.',
  sustituye: 'Cuenta la nota de la recuperación, aunque sea más baja que la que tenías.',
  maximo_5: 'La recuperación cuenta como mucho un 5, pero nunca te baja la nota que ya tenías.',
};

export const SAVE_FAILED = 'No se ha guardado. Mira el aviso de arriba.';

export function formatDate(iso: string): string {
  return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Lo que escribe el alumno ("7,5" o "7.5") como número. Vacío: null. Texto que no es número: NaN. */
export function parseDecimal(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  return /^\d*\.?\d+$/.test(clean) ? Number(clean) : NaN;
}

/** Número para rellenar un campo de texto, con coma decimal. */
export function decimalText(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',');
}

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function Tag({ tone = 'neutral', title, children }: { tone?: 'neutral' | 'provisional' | 'ok'; title?: string; children: ReactNode }) {
  return (
    <span className={'grade-tag ' + tone} title={title}>
      {children}
    </span>
  );
}

export const PROVISIONAL_HELP = 'Provisional: aún faltan notas de algún trimestre o categoría.';

export function ProvisionalTag() {
  return (
    <Tag tone="provisional" title={PROVISIONAL_HELP}>
      Provisional
    </Tag>
  );
}

/** Botón de borrar con confirmación dentro de la interfaz (sin confirm()). */
export function ConfirmButton({
  label,
  question,
  disabled,
  onConfirm,
  className = 'small',
  confirmLabel = 'Sí, borrar',
}: {
  label: string;
  question: string;
  disabled?: boolean;
  onConfirm: () => Promise<unknown>;
  className?: string;
  confirmLabel?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={className} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-confirm" role="group" aria-label={question}>
      <span>{question}</span>
      <button
        type="button"
        className="danger-button"
        disabled={disabled}
        onClick={async () => {
          await onConfirm();
          setAsking(false);
        }}
      >
        {confirmLabel}
      </button>
      <button type="button" className="small" autoFocus onClick={() => setAsking(false)}>
        Cancelar
      </button>
    </span>
  );
}

/** "Objetivo 8,00", y si ya se ha alcanzado, "conseguido". */
export function TargetText({ value, target }: { value: number | null; target: number | null }) {
  if (target === null) return null;
  const reached = value !== null && value >= target;
  return (
    <span className="grade-target">
      Objetivo {formatGrade(target)}
      {reached && <Tag tone="ok">Conseguido</Tag>}
    </span>
  );
}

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

/**
 * Ventana encima de la pantalla para formularios. Se cierra con la X o con Escape.
 * Se pinta en <body> para que no herede estilos del sitio desde el que se abre (p. ej. la Agenda).
 */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="overlay">
      <section className="modal grades-modal" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="close icon" aria-label="Cerrar" onClick={onClose}>
          <X size={18} />
        </button>
        <h2>{title}</h2>
        {children}
      </section>
    </div>,
    document.body,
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
