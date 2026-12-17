// Piezas pequeñas compartidas por la sección Notas.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { RetakePolicy, TestDef } from '../lib/grades-math';

import { formatGrade } from '../lib/grades-format';

export { TERM_NAMES, formatGrade, formatNeeded, formatNumber } from '../lib/grades-format';
// Piezas para que la pantalla quepa en la ventana: están en fit-screen.tsx, que usan también otras secciones.
export { FIT_QUERY, Pager, Tabs, fitCount, useElementSize, useFitScreen, usePages } from './fit-screen';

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

/** Criterios escritos a mano («4.1, 4.2; 5.1»), sin repetir. */
export function parseCriteria(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,;\n]+/)
        .map(part => part.trim())
        .filter(Boolean),
    ),
  ];
}

/** Lo que dice una prueba en una línea: sus criterios o lo que tiene de especial. */
export function testSummary(test: TestDef): string {
  if (test.special === 'lectura') return 'Lectura: con un 5 o más suma nota / 10 al trimestre.';
  if (test.special === 'no_cuenta') return 'No cuenta para la nota.';
  if (test.special === 'subida') return 'Subida por tema: si sacas tu media o más, esos temas pasan a tener esa nota.';
  return test.criteria.length ? `Criterios: ${test.criteria.join(', ')}.` : 'Sin criterios.';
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

/**
 * ⓘ junto al nombre de un campo: al tocarlo, su explicación en una línea. Va en un <span>
 * (no dentro de <label>, para que al tocarlo no salte al campo).
 */
export function FieldLabel({ text, info, htmlFor }: { text: string; info: string; htmlFor?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="field-label">
      <span className="field-label-row">
        {htmlFor ? <label htmlFor={htmlFor}>{text}</label> : <span>{text}</span>}
        <button type="button" className="info-tip" aria-label={`Qué es «${text}»`} aria-expanded={open} onClick={() => setOpen(value => !value)}>
          ⓘ
        </button>
      </span>
      {open && <small className="info-tip-text">{info}</small>}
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
