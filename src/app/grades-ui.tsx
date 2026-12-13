// Piezas pequeñas compartidas por la sección Notas.
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { RetakePolicy, Term } from '../lib/grades-math';

export type Mutate = (body: Record<string, unknown>) => Promise<boolean>;

export const TERM_NAMES: Record<Term, string> = { 1: '1.er trimestre', 2: '2.º trimestre', 3: '3.er trimestre' };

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

/** Nota con 2 decimales y formato es-ES: 7,50. Sin nota: —. */
export function formatGrade(value: number | null): string {
  if (value === null) return '—';
  return value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Número sin ceros de relleno: 70, 33,5. */
export function formatNumber(value: number): string {
  return value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
}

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

export function Tag({ tone = 'neutral', children }: { tone?: 'neutral' | 'provisional' | 'ok'; children: ReactNode }) {
  return <span className={'grade-tag ' + tone}>{children}</span>;
}

/** Botón de borrar con confirmación dentro de la interfaz (sin confirm()). */
export function ConfirmButton({
  label,
  question,
  disabled,
  onConfirm,
}: {
  label: string;
  question: string;
  disabled?: boolean;
  onConfirm: () => Promise<unknown>;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="small" disabled={disabled} onClick={() => setAsking(true)}>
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
        Sí, borrar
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
