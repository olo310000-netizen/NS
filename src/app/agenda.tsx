'use client';
// Agenda: planning del día y calendario (mes o semana).
// - Un bloque se mueve a otro día arrastrándolo: con el ratón, o manteniéndolo pulsado en
//   pantallas táctiles. Después sale «Movido al jueves 17 · Deshacer». Los eventos de
//   Google no se arrastran.
// - En ordenador e iPad cabe en la ventana: el planning se pagina y cada día del calendario
//   enseña los bloques que caben («+2 más» abre ese día en el planning).
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { CalendarDays, CalendarSync, Check, ChevronLeft, ChevronRight, Plus, RefreshCw, Timer } from 'lucide-react';
import { colors, subjects } from '../lib/subjects';
import { toneStyle } from './tone';
import { canMove, movedDates, movedText, shiftDay } from '../lib/agenda-move';
import type { GradesSummary } from '../lib/grades-model';
import { ExamGrade } from './grades-agenda';
import { Pager, fitCount, useElementSize, useFitScreen, usePages, type Mutate } from './grades-ui';

export type AgendaItem = {
  id: string;
  title: string;
  date: string;
  start: string;
  end: string;
  subject: string;
  notes: string;
  kind: string;
  status: string;
  endDate?: string;
  source?: string;
};

export type MoveDates = { date: string; endDate: string };

/** Día 'AAAA-MM-DD' en hora de Madrid. */
export const isoDay = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
const parse = (day: string) => new Date(day + 'T12:00:00');
const dayLabel = (day: string) =>
  parse(day).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
const shortLabel = (day: string) => `${parse(day).getDate()} ${parse(day).toLocaleDateString('es', { month: 'short' })}`;
const covers = (item: AgendaItem, day: string) => item.date <= day && (item.endDate || item.date) >= day;
const timeText = (item: AgendaItem) => (item.start ? `${item.start}–${item.end}` : 'Sin hora');
/** Importado de Google Calendar: se ve con una marca y no se cambia en la app. */
const fromGoogle = (item: AgendaItem) => item.source === 'google';
const WEEKDAYS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

// Alturas fijas de agenda.css (en px) para saber cuántos bloques caben en la ventana.
const TASK_HEIGHT = 124; // .agenda-v2.fit .v2-task
const CELL_HEAD = 36; // número del día y márgenes de la celda
const MONTH_EVENT = 20; // bloque en el mes: 18 + 2 de separación
const WEEK_EVENT = 42; // bloque en la semana: 38 + 4
const WEEK_ADD = 44; // botón «+» de la semana

// ---------- Arrastrar ----------

type Drag = {
  item: AgendaItem;
  from: string;
  x: number;
  y: number;
  over: string | null;
};

/** El día (data-day) que hay debajo del puntero. */
function dayAt(x: number, y: number): string | null {
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]');
  return cell?.dataset.day ?? null;
}

/** Tras soltar, el navegador manda un clic: no tiene que abrir el bloque. */
function swallowNextClick() {
  const block = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', block, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener('click', block, { capture: true }), 350);
}

/**
 * Arrastrar con eventos de puntero (ratón y táctil). Con ratón empieza al moverlo unos
 * píxeles; en táctil, al mantener pulsado (si el dedo se mueve antes, es scroll).
 */
function useDragMove(onDrop: (item: AgendaItem, from: string, to: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  const stopRef = useRef<() => void>(() => {});
  useEffect(() => () => stopRef.current(), []);

  function start(event: ReactPointerEvent, item: AgendaItem, from: string) {
    if (event.button !== 0 || !canMove(item)) return;
    stopRef.current();
    const pointerId = event.pointerId;
    const touch = event.pointerType !== 'mouse';
    const x0 = event.clientX;
    const y0 = event.clientY;
    let last = { x: x0, y: y0 };
    let active = false;
    let over: string | null = null;
    let timer = 0;

    const begin = () => {
      active = true;
      over = from;
      window.getSelection()?.removeAllRanges();
      document.body.classList.add('agenda-dragging');
      navigator.vibrate?.(8);
      setDrag({ item, from, x: last.x, y: last.y, over });
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      last = { x: e.clientX, y: e.clientY };
      if (!active) {
        const distance = Math.hypot(e.clientX - x0, e.clientY - y0);
        if (touch) {
          if (distance > 10) stop(); // se ha movido antes de tiempo: es scroll
          return;
        }
        if (distance < 6) return;
        begin();
      }
      over = dayAt(e.clientX, e.clientY);
      setDrag(old => old && { ...old, x: e.clientX, y: e.clientY, over });
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dropped = active ? over : null;
      if (active) swallowNextClick();
      stop();
      if (dropped && dropped !== from) dropRef.current(item, from, dropped);
    };
    // Mientras se arrastra con el dedo, la página no se desplaza.
    const touchMove = (e: TouchEvent) => {
      if (active && e.cancelable) e.preventDefault();
    };
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      document.removeEventListener('touchmove', touchMove);
      document.body.classList.remove('agenda-dragging');
      stopRef.current = () => {};
      if (active) setDrag(null);
      active = false;
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    document.addEventListener('touchmove', touchMove, { passive: false });
    if (touch) timer = window.setTimeout(begin, 350);
    stopRef.current = stop;
  }

  return { drag, start };
}

// ---------- Agenda ----------

export default function Agenda({
  items,
  date,
  onSelect,
  signedIn,
  busy,
  summary,
  mutate,
  onAdd,
  onEdit,
  onReload,
  onMove,
  onFocus,
}: {
  items: AgendaItem[];
  date: string;
  onSelect: (day: string) => void;
  signedIn: boolean;
  busy: boolean;
  summary: GradesSummary | null;
  mutate: Mutate;
  onAdd: (day: string) => void;
  onEdit: (item: AgendaItem) => void;
  onReload: () => void;
  onMove: (item: AgendaItem, dates: MoveDates) => Promise<boolean>;
  /** «Concentrarme»: abre el modo concentración con la asignatura de la tarea. */
  onFocus?: (item: AgendaItem) => void;
}) {
  const fit = useFitScreen();
  const today = isoDay(new Date());
  const [anchor, setAnchor] = useState(today);
  const [view, setView] = useState<'month' | 'week'>('month');
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function drop(item: AgendaItem, from: string, to: string) {
    const dates = movedDates(item, from, to);
    if (!dates) return;
    const before = { date: item.date, endDate: item.endDate || '' };
    onSelect(to);
    if (!(await onMove(item, dates))) return;
    setToast({
      text: movedText(to),
      undo: async () => {
        setToast(null);
        if (await onMove(item, before)) onSelect(from);
      },
    });
  }
  const { drag, start } = useDragMove(drop);
  const dragProps = (item: AgendaItem, from: string) =>
    signedIn && canMove(item)
      ? {
          onPointerDown: (event: ReactPointerEvent) => start(event, item, from),
          onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
        }
      : {};
  const dragClass = (item: AgendaItem) => (signedIn && canMove(item) ? ' movable' : '') + (drag?.item.id === item.id ? ' dragging' : '');

  // Planning del día, paginado si no cabe.
  const dayItems = items.filter(item => date && covers(item, date)).sort((a, b) => a.start.localeCompare(b.start));
  const [listRef, listSize] = useElementSize<HTMLDivElement>();
  // Si el planning es ancho (iPad en vertical), las tarjetas van en dos columnas.
  const columns = fit && listSize.width >= 520 ? 2 : 1;
  const pages = usePages(dayItems.length, fit ? fitCount(listSize.height, TASK_HEIGHT, 0) * columns : dayItems.length);
  useEffect(() => pages.setPage(0), [date]);
  const shownItems = fit ? dayItems.slice(pages.start, pages.end) : dayItems;

  // Calendario.
  const current = parse(anchor);
  const offset = (new Date(current.getFullYear(), current.getMonth(), 1).getDay() + 6) % 7;
  const monday = shiftDay(anchor, -((current.getDay() + 6) % 7));
  const days =
    view === 'month'
      ? Array.from({ length: 42 }, (_, n) => isoDay(new Date(current.getFullYear(), current.getMonth(), 1 - offset + n, 12)))
      : Array.from({ length: 7 }, (_, n) => shiftDay(monday, n));
  const moveCalendar = (direction: number) =>
    setAnchor(view === 'week' ? shiftDay(anchor, direction * 7) : isoDay(new Date(current.getFullYear(), current.getMonth() + direction, 1, 12)));
  const [gridRef, gridSize] = useElementSize<HTMLDivElement>();
  const cellHeight = view === 'month' ? gridSize.height / 6 : gridSize.height;
  const capacity = !fit
    ? view === 'month'
      ? 3
      : 50
    : view === 'month'
      ? Math.max(1, Math.floor((cellHeight - CELL_HEAD + 2) / MONTH_EVENT))
      : Math.max(1, Math.floor((cellHeight - CELL_HEAD - WEEK_ADD + 4) / WEEK_EVENT));

  return (
    <div className={'agenda-v2' + (fit ? ' fit' : '')}>
      <section className="panel day-plan">
        <div className="panel-head">
          <div>
            <span className="eyebrow">PLANNING DEL DÍA</span>
            <h3 className="capitalize">{date && dayLabel(date)}</h3>
          </div>
          <button onClick={onReload} className="icon" aria-label="Actualizar planning">
            <RefreshCw size={16} />
          </button>
        </div>
        <div className={'day-list' + (columns === 2 ? ' two-columns' : '')} ref={listRef}>
          {shownItems.length ? (
            shownItems.map(item => (
              <article
                key={item.id}
                className={'v2-task' + (item.status === 'done' ? ' done' : '') + (fromGoogle(item) ? ' from-google' : '') + dragClass(item)}
                {...dragProps(item, date)}
              >
                <div className="task-time">
                  {timeText(item)}
                  {fromGoogle(item) ? (
                    <span className="google-pill">
                      <CalendarSync size={10} aria-hidden="true" /> Google Calendar
                    </span>
                  ) : (
                    <span className="tone" style={toneStyle(colors[item.subject])}>{subjects[item.subject]}</span>
                  )}
                </div>
                {fromGoogle(item) ? (
                  <p className="task-title" title={fit ? item.title : undefined}>
                    {item.title}
                  </p>
                ) : (
                  <button className="task-title" title={fit ? item.title : undefined} onClick={() => onEdit(item)}>
                    {item.title}
                  </button>
                )}
                {(item.notes || fit) && <p className="task-notes">{item.notes}</p>}
                {fromGoogle(item) ? (
                  <div className="task-actions">
                    <span className="google-note">Se cambia en Google Calendar</span>
                  </div>
                ) : (
                  <div className="task-actions">
                    <button
                      disabled={busy}
                      onClick={() =>
                        mutate({
                          action: 'status',
                          id: item.id,
                          status: item.status === 'done' ? 'pending' : 'done',
                        })
                      }
                    >
                      <Check size={15} />
                      {item.status === 'done' ? 'Hecho' : 'Marcar hecho'}
                    </button>
                    {item.kind === 'exam' && <ExamGrade entry={item} summary={summary} busy={busy} mutate={mutate} />}
                    {/* Concentrarme: tareas, estudio y exámenes que aún no han pasado (en los pasados va «Poner nota»). */}
                    {onFocus &&
                      item.kind !== 'personal' &&
                      item.status !== 'done' &&
                      (item.kind !== 'exam' || (item.endDate || item.date) >= isoDay(new Date())) && (
                        <button onClick={() => onFocus(item)}>
                          <Timer size={14} aria-hidden="true" />
                          Concentrarme
                        </button>
                      )}
                    <button onClick={() => onEdit(item)}>
                      Editar<span className="task-edit-more"> / mover</span>
                    </button>
                  </div>
                )}
              </article>
            ))
          ) : (
            <div className="empty">
              <CalendarDays size={26} />
              <h3>Tu día, a tu ritmo.</h3>
              <p>No hay bloques para este día.</p>
            </div>
          )}
        </div>
        <div className="day-foot">
          <button className="add-block" onClick={() => onAdd(date)} disabled={!signedIn}>
            <Plus size={16} /> Añadir bloque
          </button>
          <Pager page={pages.page} pages={pages.pages} onChange={pages.setPage} label="Páginas del planning" />
        </div>
      </section>

      <section className="panel calendar v2-calendar">
        <div className="panel-head">
          <div className="actions">
            <button className="icon" onClick={() => moveCalendar(-1)} aria-label="Periodo anterior">
              <ChevronLeft size={18} />
            </button>
            <h3 className="capitalize">
              {view === 'month'
                ? current.toLocaleDateString('es', {
                    month: 'long',
                    year: 'numeric',
                  })
                : `${shortLabel(monday)} – ${shortLabel(shiftDay(monday, 6))}`}
            </h3>
            <button className="icon" onClick={() => moveCalendar(1)} aria-label="Periodo siguiente">
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="actions">
            <button
              className="small"
              onClick={() => {
                setAnchor(today);
                onSelect(today);
              }}
            >
              Hoy
            </button>
            <div className="segmented">
              <button className={view === 'month' ? 'selected' : ''} onClick={() => setView('month')}>
                Mes
              </button>
              <button className={view === 'week' ? 'selected' : ''} onClick={() => setView('week')}>
                Semana
              </button>
            </div>
          </div>
        </div>
        <div className={'calendar-body' + (view === 'week' ? ' week-scroll' : '')}>
          <div className="weekdays">
            {WEEKDAYS.map(day => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className={view === 'month' ? 'calendar-grid' : 'week-grid'} ref={gridRef}>
            {days.map(day => {
              const entries = items.filter(item => covers(item, day) && (view !== 'month' || item.kind !== 'study'));
              const limit = capacity;
              // En la versión que cabe en la ventana, «+2 más» va junto al número del día.
              const more = entries.length > limit && (
                <button className="overflow-events" onClick={() => onSelect(day)}>
                  +{entries.length - limit} más
                </button>
              );
              const muted = view === 'month' && parse(day).getMonth() !== current.getMonth();
              const target = drag && drag.over === day && drag.from !== day;
              return (
                <div
                  key={day}
                  data-day={day}
                  className={
                    'calendar-cell' +
                    (view === 'week' ? ' week-cell' : '') +
                    (day === date ? ' selected' : '') +
                    (muted ? ' muted' : '') +
                    (target ? ' drop-target' : '')
                  }
                >
                  <div className="cell-head">
                    <button className={'date-button' + (day === today ? ' is-today' : '')} onClick={() => onSelect(day)} aria-label={dayLabel(day)}>
                      {parse(day).getDate()}
                    </button>
                    {fit && more}
                  </div>
                  {entries.slice(0, limit).map(item => (
                    <button
                      key={item.id}
                      className={'cal-event' + (item.status === 'done' ? ' done' : '') + (fromGoogle(item) ? ' from-google' : ' tone') + dragClass(item)}
                      style={fromGoogle(item) ? undefined : toneStyle(colors[item.subject])}
                      title={fromGoogle(item) ? `${item.title} · Google Calendar` : fit ? item.title : undefined}
                      onClick={() => {
                        onSelect(day);
                        if (!fromGoogle(item)) onEdit(item);
                      }}
                      {...dragProps(item, day)}
                    >
                      {view === 'week' && <small>{timeText(item)}</small>}
                      <span>
                        {fromGoogle(item) && <CalendarSync size={10} aria-label="Google Calendar" className="google-mark" />}
                        {item.title}
                      </span>
                    </button>
                  ))}
                  {!fit && more}
                  {view === 'week' && (
                    <button className="week-add" disabled={!signedIn} onClick={() => onAdd(day)} aria-label={'Añadir bloque ' + dayLabel(day)}>
                      +
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {drag && (
        <div
          className="drag-ghost tone"
          style={toneStyle(colors[drag.item.subject], { left: drag.x, top: drag.y })}
          aria-hidden="true"
        >
          {drag.item.title}
        </div>
      )}
      <div className="agenda-toast-slot" role="status" aria-live="polite">
        {toast && (
          <div className="agenda-toast">
            <span>{toast.text}</span>
            <span aria-hidden="true">·</span>
            <button onClick={toast.undo}>Deshacer</button>
          </div>
        )}
      </div>
    </div>
  );
}
