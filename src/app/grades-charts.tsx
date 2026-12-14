// Gráficas de Notas en SVG propio, sin librerías. Colores comprobados con el
// validador de paletas (daltonismo y contraste): notas en azul, media en naranja,
// trimestres en una escala de azules de claro a oscuro.
import { useMemo, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { TERMS, subjectScore } from '../lib/grades-math';
import type { GradeItem } from '../lib/grades-schema';
import type { GradeSubject } from '../lib/grades-model';
import { Pager, TERM_NAMES, fitCount, formatDate, formatGrade, useElementSize, usePages } from './grades-ui';

// Colores del tema (src/app/theme.css): cambian en modo oscuro. En SVG van en style, no como atributos.
const NOTE_COLOR = 'var(--chart-note)';
const MEAN_COLOR = 'var(--chart-mean)';
const TERM_COLORS = ['var(--chart-term-1)', 'var(--chart-term-2)', 'var(--chart-term-3)'] as const;
const GRID_COLOR = 'var(--chart-grid)';
const AXIS_TEXT = 'var(--muted)';
const INK = 'var(--ink)';
const SURFACE = 'var(--card)';
const CROSS_COLOR = 'var(--chart-cross)';
const TICKS = [0, 2, 4, 6, 8, 10];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY = 86_400_000;

const time = (iso: string) => Date.parse(iso + 'T00:00:00Z');

function kindName(item: GradeItem): string {
  if (item.kind === 'recuperacion_final') return 'Recuperación final';
  if (item.kind === 'recuperacion_trimestre') return 'Recuperación';
  return item.title;
}

/* ---------- Evolución de una asignatura ---------- */

interface DatePoint {
  date: string;
  items: GradeItem[];
  /** Nota de la asignatura contando lo que había hasta ese día. */
  mean: number | null;
}

/**
 * Cada nota como un punto en su fecha y la nota de la asignatura acumulada
 * (con sus categorías, trimestres y recuperaciones) como una línea.
 */
/**
 * Las etiquetas de la derecha (nota final y objetivo) se separan si se pisan,
 * repartiéndose alrededor de su punto medio.
 */
function gutterLabels(end: number | null, target: number | null, top: number, bottom: number) {
  const GAP = 15;
  if (end === null || target === null || Math.abs(end - target) >= GAP) return { end: end ?? 0, target: target ?? 0 };
  const middle = Math.min(Math.max((end + target) / 2, top + GAP / 2), bottom - GAP / 2);
  const endBelow = end > target || (end === target && end < (top + bottom) / 2);
  return endBelow
    ? { end: middle + GAP / 2, target: middle - GAP / 2 }
    : { end: middle - GAP / 2, target: middle + GAP / 2 };
}

export function EvolutionChart({ subject, fit }: { subject: GradeSubject; fit: boolean }) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const points = useMemo<DatePoint[]>(() => {
    const items = [...subject.items].sort((a, b) => a.date.localeCompare(b.date));
    const dates = [...new Set(items.map(item => item.date))];
    return dates.map(date => ({
      date,
      items: items.filter(item => item.date === date),
      mean: subjectScore(subject.config, items.filter(item => item.date <= date)).final.value,
    }));
  }, [subject]);

  if (subject.items.length < 2) {
    return <p className="chart-empty">Cuando tengas al menos 2 notas, aquí verás cómo evoluciona tu media.</p>;
  }

  const target = subject.config.courseTarget;
  const width = Math.max(size.width, 260);
  const height = fit ? Math.max(size.height - 2, 160) : 240;
  const margin = { top: 14, right: 58, bottom: 26, left: 30 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const first = time(points[0].date);
  const last = time(points[points.length - 1].date);
  const pad = Math.max(2 * DAY, (last - first) * 0.04);
  const start = first - pad;
  const span = last + pad - start;
  const x = (iso: string) => margin.left + ((time(iso) - start) / span) * plotW;
  const y = (mark: number) => margin.top + (1 - mark / 10) * plotH;

  // Marcas del eje X: el día 1 de cada mes, sin que se pisen.
  const ticks: { at: number; label: string }[] = [];
  const cursor = new Date(start);
  cursor.setUTCDate(1);
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  while (cursor.getTime() <= start + span) {
    const at = margin.left + ((cursor.getTime() - start) / span) * plotW;
    if (!ticks.length || at - ticks[ticks.length - 1].at >= 34) ticks.push({ at, label: MONTHS[cursor.getUTCMonth()] });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  if (ticks.length < 2) {
    ticks.length = 0;
    ticks.push({ at: x(points[0].date), label: formatDate(points[0].date) });
    if (points.length > 1) ticks.push({ at: x(points[points.length - 1].date), label: formatDate(points[points.length - 1].date) });
  }

  const withMean = points.filter(point => point.mean !== null);
  const line = withMean.map((point, index) => `${index ? 'L' : 'M'}${x(point.date).toFixed(1)},${y(point.mean!).toFixed(1)}`).join(' ');
  const end = withMean[withMean.length - 1];
  const labels = gutterLabels(end ? y(end.mean!) : null, target !== null ? y(target) : null, margin.top, height - margin.bottom);

  function nearest(clientX: number, rect: DOMRect) {
    const at = clientX - rect.left;
    let best = 0;
    points.forEach((point, index) => {
      if (Math.abs(x(point.date) - at) < Math.abs(x(points[best].date) - at)) best = index;
    });
    return best;
  }
  const onPointer = (event: PointerEvent<SVGRectElement>) => {
    const svg = event.currentTarget.ownerSVGElement;
    if (svg) setActive(nearest(event.clientX, svg.getBoundingClientRect()));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') setActive(index => Math.min(points.length - 1, (index ?? -1) + 1));
    else if (event.key === 'ArrowLeft') setActive(index => Math.max(0, (index ?? points.length) - 1));
    else if (event.key === 'Escape') setActive(null);
    else return;
    event.preventDefault();
  };

  const shown = active === null ? null : points[active];
  const tipLeft = shown ? Math.min(Math.max(x(shown.date), 90), width - 90) : 0;

  return (
    <div className="grade-chart">
      <div className="chart-legend" aria-hidden="true">
        <span>
          <i className="key-dot" style={{ background: NOTE_COLOR }} /> Notas
        </span>
        <span>
          <i className="key-line" style={{ background: MEAN_COLOR }} /> Tu nota acumulada
        </span>
        {target !== null && (
          <span>
            <i className="key-dash" /> Objetivo
          </span>
        )}
      </div>
      <div
        className="chart-area"
        ref={ref}
        tabIndex={0}
        role="group"
        aria-label={`Evolución de ${subject.name}. Usa las flechas para recorrer las fechas.`}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        <svg width={width} height={height} aria-hidden="true">
          {TICKS.map(tick => (
            <g key={tick}>
              <line style={{ stroke: GRID_COLOR }} x1={margin.left} x2={margin.left + plotW} y1={y(tick)} y2={y(tick)} strokeWidth={1} />
              <text style={{ fill: AXIS_TEXT }} x={margin.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11}>
                {tick}
              </text>
            </g>
          ))}
          {ticks.map(tick => (
            <text style={{ fill: AXIS_TEXT }} key={tick.at} x={tick.at} y={height - 8} textAnchor="middle" fontSize={11}>
              {tick.label}
            </text>
          ))}
          {target !== null && (
            <g>
              <line style={{ stroke: AXIS_TEXT }} x1={margin.left} x2={margin.left + plotW} y1={y(target)} y2={y(target)} strokeWidth={1.5} strokeDasharray="6 4" />
              <text style={{ fill: AXIS_TEXT }} x={margin.left + plotW + 6} y={labels.target} dy="0.32em" fontSize={11}>
                {formatGrade(target)}
              </text>
            </g>
          )}
          {shown && <line style={{ stroke: CROSS_COLOR }} x1={x(shown.date)} x2={x(shown.date)} y1={margin.top} y2={margin.top + plotH} strokeWidth={1} />}
          {line && <path style={{ stroke: MEAN_COLOR }} d={line} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {end && (
            <g>
              <circle style={{ fill: MEAN_COLOR, stroke: SURFACE }} cx={x(end.date)} cy={y(end.mean!)} r={4.5} strokeWidth={2} />
              <text style={{ fill: INK }} x={margin.left + plotW + 6} y={labels.end} dy="0.32em" fontSize={12} fontWeight={700}>
                {formatGrade(end.mean)}
              </text>
            </g>
          )}
          {/* Las notas van encima de la línea: son el dato. */}
          {points.flatMap(point =>
            point.items.map(item => (
              <circle style={{ fill: NOTE_COLOR, stroke: SURFACE }} key={item.id} cx={x(point.date)} cy={y(item.mark)} r={5} strokeWidth={2} />
            )),
          )}
          <rect
            x={margin.left}
            y={margin.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={event => event.pointerType === 'mouse' && setActive(null)}
          />
        </svg>
        {shown && (
          <div className="chart-tip" style={{ left: tipLeft }} role="status">
            <small>{formatDate(shown.date)}</small>
            {shown.items.map(item => (
              <span key={item.id}>
                <b>{formatGrade(item.mark)}</b> {kindName(item)}
              </span>
            ))}
            <span>
              <b>{formatGrade(shown.mean)}</b> tu nota hasta ese día
            </span>
          </div>
        )}
      </div>
      <table className="grades-sr-only">
        <caption>Notas de {subject.name} por fecha</caption>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Notas</th>
            <th>Tu nota acumulada</th>
          </tr>
        </thead>
        <tbody>
          {points.map(point => (
            <tr key={point.date}>
              <td>{formatDate(point.date)}</td>
              <td>{point.items.map(item => `${kindName(item)}: ${formatGrade(item.mark)}`).join('; ')}</td>
              <td>{formatGrade(point.mean)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Medias por trimestre de todas las asignaturas ---------- */

const BAR = 9;
const BAR_GAP = 2;
const AXIS_H = 24;

/** Barras horizontales: por cada asignatura, la media de sus tres trimestres. */
export function TermMeansChart({ subjects, fit }: { subjects: GradeSubject[]; fit: boolean }) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const [active, setActive] = useState<string | null>(null);
  const withMarks = subjects.filter(subject => subject.score.terms.some(term => term.value !== null));
  // Solo los trimestres que ya tienen alguna nota, para no dejar huecos vacíos.
  const terms = TERMS.filter(term => withMarks.some(subject => subject.score.terms[term - 1].value !== null));
  const GROUP = terms.length * BAR + Math.max(0, terms.length - 1) * BAR_GAP;
  const ROW = GROUP + 16;

  const perPage = fit ? fitCount(size.height - AXIS_H - 8, ROW, 0) : 8;
  const { page, pages, setPage, start, end } = usePages(withMarks.length, perPage);

  if (!withMarks.length) {
    return <p className="chart-empty">Cuando tengas notas, aquí verás la media de cada trimestre de tus asignaturas.</p>;
  }

  const shown = withMarks.slice(start, end);
  const width = Math.max(size.width, 260);
  const labelW = Math.min(190, Math.max(96, Math.round(width * 0.3)));
  const margin = { left: labelW + 10, right: 44 };
  const plotW = width - margin.left - margin.right;
  const height = shown.length * ROW + AXIS_H;
  const x = (mark: number) => margin.left + (mark / 10) * plotW;
  const passX = x(5);
  const maxChars = Math.max(8, Math.floor(labelW / 6.6));
  const short = (name: string) => (name.length > maxChars ? name.slice(0, maxChars - 1).trimEnd() + '…' : name);
  /** Se etiqueta solo el último trimestre con nota de cada asignatura; el resto, al pasar por encima. */
  const lastTerm = (subject: GradeSubject) => [...subject.score.terms].reverse().find(term => term.value !== null)?.term;
  const activeSubject = shown.find(subject => subject.id === active);

  return (
    <div className="grade-chart">
      <div className="chart-legend" aria-hidden="true">
        {terms.map(term => (
          <span key={term}>
            <i className="key-bar" style={{ background: TERM_COLORS[term - 1] }} /> {TERM_NAMES[term]}
          </span>
        ))}
        <span>
          <i className="key-dash" /> Aprobado (5)
        </span>
      </div>
      <div className="chart-area" ref={ref}>
        <svg width={width} height={height} aria-hidden="true">
          {TICKS.map(tick => (
            <g key={tick}>
              <line style={{ stroke: GRID_COLOR }} x1={x(tick)} x2={x(tick)} y1={0} y2={height - AXIS_H} strokeWidth={1} />
              <text style={{ fill: AXIS_TEXT }} x={x(tick)} y={height - 8} textAnchor="middle" fontSize={11}>
                {tick}
              </text>
            </g>
          ))}
          {shown.map((subject, row) => {
            const top = row * ROW + 8;
            const labelled = lastTerm(subject);
            return (
              <g
                key={subject.id}
                onPointerEnter={() => setActive(subject.id)}
                onPointerDown={() => setActive(subject.id)}
                onPointerLeave={event => event.pointerType === 'mouse' && setActive(null)}
                opacity={active && active !== subject.id ? 0.55 : 1}
              >
                <rect x={0} y={row * ROW} width={width} height={ROW} fill="transparent" />
                <text style={{ fill: INK }} x={labelW} y={top + GROUP / 2} dy="0.32em" textAnchor="end" fontSize={12}>
                  {short(subject.name)}
                </text>
                {subject.score.terms.map(term => {
                  const slot = terms.indexOf(term.term);
                  if (term.value === null || slot < 0) return null;
                  const barY = top + slot * (BAR + BAR_GAP);
                  const barW = Math.max(x(term.value) - margin.left, 2);
                  const radius = Math.min(4, barW / 2, BAR / 2);
                  return (
                    <g key={term.term}>
                      <path
                        style={{ fill: TERM_COLORS[term.term - 1] }}
                        d={`M${margin.left},${barY} h${barW - radius} a${radius},${radius} 0 0 1 ${radius},${radius} v${BAR - 2 * radius} a${radius},${radius} 0 0 1 ${-radius},${radius} h${-(barW - radius)} z`}
                      />
                      {term.term === labelled && (
                        <text style={{ fill: INK }} x={margin.left + barW + 5} y={barY + BAR / 2} dy="0.32em" fontSize={11} fontWeight={700}>
                          {formatGrade(term.value)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          <line style={{ stroke: AXIS_TEXT }} x1={passX} x2={passX} y1={0} y2={height - AXIS_H} strokeWidth={1.5} strokeDasharray="6 4" />
        </svg>
        {activeSubject && (
          <div className="chart-tip" style={{ left: Math.min(Math.max(margin.left + plotW / 2, 90), width - 90), top: Math.max(0, shown.indexOf(activeSubject) * ROW - 4) }} role="status">
            <small>{activeSubject.name}</small>
            {activeSubject.score.terms.map(term => (
              <span key={term.term}>
                <b>{formatGrade(term.value)}</b> {TERM_NAMES[term.term]}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="chart-foot">
        <span className="grades-hint">Toca una asignatura para ver sus tres trimestres.</span>
        <Pager page={page} pages={pages} onChange={setPage} label="Páginas de la gráfica" />
      </div>
      <table className="grades-sr-only">
        <caption>Media de cada trimestre por asignatura</caption>
        <thead>
          <tr>
            <th>Asignatura</th>
            {TERMS.map(term => (
              <th key={term}>{TERM_NAMES[term]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {withMarks.map(subject => (
            <tr key={subject.id}>
              <td>{subject.name}</td>
              {subject.score.terms.map(term => (
                <td key={term.term}>{formatGrade(term.value)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
