/**
 * Lee un calendario iCal (.ics, el formato de la «Dirección secreta en formato iCal» de
 * Google Calendar) y lo convierte en bloques de la Agenda, en hora de Madrid.
 *
 * - Eventos con hora (TZID, UTC o sin zona = Madrid) y de día completo (DTEND no se incluye).
 * - Repeticiones (RRULE) dentro de la ventana: FREQ DAILY/WEEKLY/MONTHLY/YEARLY con INTERVAL,
 *   COUNT, UNTIL, BYDAY (también 2MO o -1FR), BYMONTHDAY, BYMONTH y WKST; EXDATE quita fechas
 *   y RECURRENCE-ID cambia o cancela una. Si una regla trae algo más, solo cuenta la primera fecha.
 * - Puro: sin red ni base de datos.
 */
import { dayDiff, shiftDay } from './agenda-move.ts';
import { MADRID, isTimeZone, madridDayTime, zonedToUtc } from './tz.ts';

/** date 'AAAA-MM-DD'; time 'HH:MM:SS' o '' (día completo); zone 'UTC' o una zona IANA. */
export type IcsTime = { date: string; time: string; zone: string };

export type IcsEvent = {
  uid: string;
  summary: string;
  description: string;
  start: IcsTime;
  end: IcsTime | null;
  duration: number | null;
  rrule: string;
  exdates: IcsTime[];
  recurrenceId: IcsTime | null;
  cancelled: boolean;
};

/** Un bloque importado, listo para la tabla entries (source 'google'). */
export type ImportedEntry = { externalId: string; title: string; date: string; endDate: string; start: string; end: string; notes: string };

const MAX_TITLE = 180;
const MAX_NOTES = 1000;
const DAY_MS = 86_400_000;

// ---------- Lectura ----------

type Line = { name: string; params: Record<string, string>; value: string };

/** Separa por un carácter que no esté entre comillas. */
function splitOutside(text: string, separator: string): string[] {
  const out: string[] = [];
  let quoted = false;
  let current = '';
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (char === separator && !quoted) {
      out.push(current);
      current = '';
    } else current += char;
  }
  out.push(current);
  return out;
}

function parseLine(line: string): Line | null {
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ':' && !quoted) {
      colon = i;
      break;
    }
  }
  if (colon <= 0) return null;
  const [name, ...rest] = splitOutside(line.slice(0, colon), ';');
  const params: Record<string, string> = {};
  for (const piece of rest) {
    const eq = piece.indexOf('=');
    if (eq > 0) params[piece.slice(0, eq).toUpperCase()] = piece.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

function zoneOf(tzid: string | undefined): string {
  if (!tzid) return MADRID;
  if (isTimeZone(tzid)) return tzid;
  // Algunos programas escriben "/mozilla.org/20070129_1/Europe/Madrid".
  const tail = tzid.split('/').slice(-2).join('/');
  return isTimeZone(tail) ? tail : MADRID;
}

function parseTime(value: string, params: Record<string, string>): IcsTime | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || params.VALUE === 'DATE') return { date, time: '', zone: '' };
  return { date, time: `${m[4]}:${m[5]}:${m[6]}`, zone: m[7] ? 'UTC' : zoneOf(params.TZID) };
}

function parseDuration(value: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim());
  if (!m) return null;
  const [w, d, h, min, s] = m.slice(2).map(n => Number(n || 0));
  const ms = ((((w * 7 + d) * 24 + h) * 60 + min) * 60 + s) * 1000;
  return m[1] === '-' ? 0 : ms;
}

function unescapeText(text: string): string {
  return text.replace(/\\([\\;,nN])/g, (_, char: string) => (char === 'n' || char === 'N' ? '\n' : char));
}

/** Las descripciones de Google pueden traer HTML: se deja el texto. */
export function plainText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Los eventos (VEVENT) de un archivo .ics. Lo que no se entiende se salta. */
export function parseIcs(text: string): IcsEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text)) return [];
  const events: IcsEvent[] = [];
  let current: IcsEvent | null = null;
  let nested = 0; // VALARM y otros bloques dentro del evento: se ignoran
  for (const raw of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const line = parseLine(raw);
    if (!line) continue;
    if (line.name === 'BEGIN') {
      if (current) nested++;
      else if (line.value.trim().toUpperCase() === 'VEVENT')
        current = {
          uid: '',
          summary: '',
          description: '',
          start: { date: '', time: '', zone: '' },
          end: null,
          duration: null,
          rrule: '',
          exdates: [],
          recurrenceId: null,
          cancelled: false,
        };
      continue;
    }
    if (line.name === 'END') {
      if (nested) nested--;
      else if (current && line.value.trim().toUpperCase() === 'VEVENT') {
        if (current.uid && current.start.date) events.push(current);
        current = null;
      }
      continue;
    }
    if (!current || nested) continue;
    const value = line.value;
    switch (line.name) {
      case 'UID':
        current.uid = value.trim();
        break;
      case 'SUMMARY':
        current.summary = unescapeText(value);
        break;
      case 'DESCRIPTION':
        current.description = unescapeText(value);
        break;
      case 'DTSTART':
        current.start = parseTime(value, line.params) ?? current.start;
        break;
      case 'DTEND':
        current.end = parseTime(value, line.params);
        break;
      case 'DURATION':
        current.duration = parseDuration(value);
        break;
      case 'RRULE':
        current.rrule = value.trim();
        break;
      case 'EXDATE':
        for (const piece of value.split(',')) {
          const time = parseTime(piece, line.params);
          if (time) current.exdates.push(time);
        }
        break;
      case 'RECURRENCE-ID':
        current.recurrenceId = parseTime(value, line.params);
        break;
      case 'STATUS':
        current.cancelled = value.trim().toUpperCase() === 'CANCELLED';
        break;
    }
  }
  return events;
}

// ---------- Fechas ----------

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;
const splitDay = (day: string) => day.split('-').map(Number) as [number, number, number];
const weekday = (day: string) => {
  const [y, m, d] = splitDay(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Instante (ms UTC). Los de día completo, a las 0:00 UTC de ese día. */
function instant(time: IcsTime): number {
  const [y, m, d] = splitDay(time.date);
  if (!time.time) return Date.UTC(y, m - 1, d);
  const [hh, mm, ss] = time.time.split(':').map(Number);
  return time.zone === 'UTC' ? Date.UTC(y, m - 1, d, hh, mm, ss) : zonedToUtc(y, m, d, hh, mm, ss, time.zone || MADRID);
}

/** Clave para comparar EXDATE y RECURRENCE-ID con una repetición. */
const keyOf = (time: IcsTime) => (time.time ? 't' + instant(time) : 'd' + time.date);

/** "20261214T170000" o "20261218": parte del id de cada repetición. */
const stamp = (time: IcsTime) => time.date.replace(/-/g, '') + (time.time ? 'T' + time.time.replace(/:/g, '') : '');

// ---------- Repeticiones ----------

const WEEKDAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const SUPPORTED = new Set(['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'WKST']);

type Rule = {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  count: number | null;
  until: IcsTime | null;
  byDay: { n: number; day: number }[];
  byMonthDay: number[];
  byMonth: number[];
  wkst: number;
};

const numbers = (text: string | undefined) => (text ? text.split(',').map(Number) : []);

function parseRule(text: string): Rule | null {
  const parts: Record<string, string> = {};
  for (const piece of text.split(';')) {
    const [key, value = ''] = piece.split('=');
    if (key) parts[key.toUpperCase()] = value.toUpperCase();
  }
  if (Object.keys(parts).some(key => !SUPPORTED.has(key))) return null;
  const freq = parts.FREQ;
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY' && freq !== 'YEARLY') return null;
  const byDay: Rule['byDay'] = [];
  for (const piece of parts.BYDAY ? parts.BYDAY.split(',') : []) {
    const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(piece);
    if (!m) return null;
    byDay.push({ n: Number(m[1] || 0), day: WEEKDAYS[m[2]] });
  }
  const byMonthDay = numbers(parts.BYMONTHDAY);
  const byMonth = numbers(parts.BYMONTH);
  if ([...byMonthDay, ...byMonth].some(n => !Number.isInteger(n) || n === 0)) return null;
  const interval = Math.max(1, Number(parts.INTERVAL || 1) || 1);
  const count = parts.COUNT ? Math.max(1, Number(parts.COUNT) || 1) : null;
  const until = parts.UNTIL ? parseTime(parts.UNTIL, {}) : null;
  return { freq, interval, count, until, byDay, byMonthDay, byMonth, wkst: WEEKDAYS[parts.WKST] ?? 1 };
}

/** Días del mes que cumplen BYDAY / BYMONTHDAY (o el mismo número de día que el inicio). */
function monthDays(year: number, month: number, rule: Rule, startDay: number): number[] {
  const total = daysInMonth(year, month);
  let days: number[] | null = null;
  if (rule.byMonthDay.length) days = rule.byMonthDay.map(n => (n > 0 ? n : total + n + 1)).filter(n => n >= 1 && n <= total);
  if (rule.byDay.length) {
    const matching = new Set<number>();
    for (const { n, day } of rule.byDay) {
      const all: number[] = [];
      for (let d = 1; d <= total; d++) if (weekday(ymd(year, month, d)) === day) all.push(d);
      if (!n) all.forEach(d => matching.add(d));
      else {
        const pick = n > 0 ? all[n - 1] : all[all.length + n];
        if (pick) matching.add(pick);
      }
    }
    days = days ? days.filter(d => matching.has(d)) : [...matching];
  }
  if (!days) days = startDay <= total ? [startDay] : [];
  return [...new Set(days)].sort((a, b) => a - b);
}

/** Días en que cae la regla, en orden, desde el primero. Empieza cerca de `from` si puede. */
function* ruleDays(rule: Rule, start: string, from: string): Generator<string> {
  const [y0, m0, d0] = splitDay(start);
  const monthOk = (day: string) => !rule.byMonth.length || rule.byMonth.includes(splitDay(day)[1]);
  // Sin COUNT no hace falta contar desde el principio: se salta hasta cerca de la ventana.
  const ahead = (periods: number) => (rule.count === null ? Math.max(0, Math.floor(periods / rule.interval) - 1) : 0);
  let steps = 0;
  const tooMany = () => ++steps > 20_000;

  if (rule.freq === 'DAILY') {
    for (let k = ahead(dayDiff(start, from)); !tooMany(); k++) {
      const day = shiftDay(start, k * rule.interval);
      const [, , d] = splitDay(day);
      if (!monthOk(day)) continue;
      if (rule.byMonthDay.length && !rule.byMonthDay.includes(d) && !rule.byMonthDay.includes(d - daysInMonth(splitDay(day)[0], splitDay(day)[1]) - 1))
        continue;
      if (rule.byDay.length && !rule.byDay.some(b => b.day === weekday(day))) continue;
      yield day;
    }
  } else if (rule.freq === 'WEEKLY') {
    const weekStart = shiftDay(start, -((weekday(start) - rule.wkst + 7) % 7));
    const offsets = [...new Set((rule.byDay.length ? rule.byDay.map(b => b.day) : [weekday(start)]).map(day => (day - rule.wkst + 7) % 7))].sort(
      (a, b) => a - b,
    );
    for (let k = ahead(Math.floor(dayDiff(weekStart, from) / 7)); !tooMany(); k++) {
      const week = shiftDay(weekStart, k * 7 * rule.interval);
      for (const offset of offsets) {
        const day = shiftDay(week, offset);
        if (day >= start && monthOk(day)) yield day;
      }
    }
  } else if (rule.freq === 'MONTHLY') {
    const [fy, fm] = splitDay(from);
    for (let k = ahead((fy - y0) * 12 + fm - m0); !tooMany(); k++) {
      const index = m0 - 1 + k * rule.interval;
      const year = y0 + Math.floor(index / 12);
      const month = (index % 12) + 1;
      if (rule.byMonth.length && !rule.byMonth.includes(month)) continue;
      for (const d of monthDays(year, month, rule, d0)) {
        const day = ymd(year, month, d);
        if (day >= start) yield day;
      }
    }
  } else {
    for (let k = ahead(splitDay(from)[0] - y0); !tooMany(); k++) {
      const year = y0 + k * rule.interval;
      for (const month of rule.byMonth.length ? [...rule.byMonth].sort((a, b) => a - b) : [m0]) {
        const days = rule.byDay.length || rule.byMonthDay.length ? monthDays(year, month, rule, d0) : d0 <= daysInMonth(year, month) ? [d0] : [];
        for (const d of days) {
          const day = ymd(year, month, d);
          if (day >= start) yield day;
        }
      }
    }
  }
}

/** Inicios (en la zona del evento) de las repeticiones hasta el final de la ventana. */
function occurrences(event: IcsEvent, window: { from: string; to: string }): IcsTime[] {
  const rule = event.rrule ? parseRule(event.rrule) : null;
  if (!rule) return [event.start];
  const out: IcsTime[] = [];
  const last = shiftDay(window.to, 2);
  const untilMs = rule.until ? (rule.until.time ? instant(rule.until) : null) : null;
  let produced = 0;
  for (const day of ruleDays(rule, event.start.date, shiftDay(window.from, -2))) {
    if (day > last) break;
    const time = { ...event.start, date: day };
    if (rule.until && (untilMs === null || !event.start.time ? day > rule.until.date : instant(time) > untilMs)) break; // UNTIL incluido
    out.push(time);
    produced++;
    if (rule.count !== null && produced >= rule.count) break;
    if (out.length > 5000) break;
  }
  return out;
}

// ---------- Bloques de la Agenda ----------

function lengthOf(event: IcsEvent): { days: number; ms: number } {
  if (!event.start.time) {
    const days = event.end ? dayDiff(event.start.date, event.end.date) : event.duration ? Math.ceil(event.duration / DAY_MS) : 1;
    return { days: Math.max(1, days), ms: 0 };
  }
  const ms = event.end ? instant(event.end) - instant(event.start) : (event.duration ?? 0);
  return { days: 0, ms: Math.max(0, ms) };
}

function toEntry(event: IcsEvent, start: IcsTime, externalId: string): ImportedEntry {
  const title = event.summary.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE) || '(Sin título)';
  const notes = plainText(event.description).slice(0, MAX_NOTES);
  const length = lengthOf(event);
  if (!start.time) {
    const lastDay = shiftDay(start.date, length.days - 1);
    return { externalId, title, date: start.date, endDate: lastDay > start.date ? lastDay : '', start: '', end: '', notes };
  }
  const begin = instant(start);
  const from = madridDayTime(begin);
  const to = madridDayTime(begin + length.ms);
  // Si acaba justo a medianoche del día siguiente, sigue siendo un evento de un día.
  const nextMidnight = to.time === '00:00' && dayDiff(from.day, to.day) === 1;
  return { externalId, title, date: from.day, endDate: to.day > from.day && !nextMidnight ? to.day : '', start: from.time, end: to.time, notes };
}

/**
 * Bloques de la Agenda de los eventos que tocan la ventana (días de Madrid, incluidos),
 * ordenados por fecha. Como mucho `limit`.
 */
export function expandEvents(events: IcsEvent[], window: { from: string; to: string }, limit = 1500): ImportedEntry[] {
  const masters = new Map<string, IcsEvent>();
  const overrides = new Map<string, Map<string, IcsEvent>>();
  for (const event of events) {
    if (event.recurrenceId) {
      if (!overrides.has(event.uid)) overrides.set(event.uid, new Map());
      overrides.get(event.uid)!.set(keyOf(event.recurrenceId), event);
    } else masters.set(event.uid, event);
  }

  const found = new Map<string, ImportedEntry>();
  const add = (entry: ImportedEntry) => {
    if ((entry.endDate || entry.date) >= window.from && entry.date <= window.to) found.set(entry.externalId, entry);
  };

  for (const [uid, event] of masters) {
    const changed = overrides.get(uid);
    if (event.cancelled) {
      overrides.delete(uid);
      continue;
    }
    if (!event.rrule) {
      add(toEntry(event, event.start, uid));
      continue;
    }
    const excluded = new Set(event.exdates.map(keyOf));
    const excludedDays = new Set(event.exdates.filter(time => !time.time).map(time => time.date));
    for (const start of occurrences(event, window)) {
      const key = keyOf(start);
      if (excluded.has(key) || excludedDays.has(start.date)) continue;
      const id = `${uid}/${stamp(start)}`;
      const override = changed?.get(key);
      if (override) {
        changed!.delete(key);
        if (!override.cancelled) add(toEntry(override, override.start, id));
      } else add(toEntry(event, start, id));
    }
  }
  // Cambios de una repetición que no se ha generado (p. ej., sin evento principal).
  for (const [uid, changed] of overrides) {
    for (const override of changed.values()) {
      if (!override.cancelled) add(toEntry(override, override.start, `${uid}/${stamp(override.recurrenceId!)}`));
    }
  }

  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title)).slice(0, limit);
}
