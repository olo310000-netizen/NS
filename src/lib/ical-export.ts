/**
 * Enlace iCal personal: los exámenes y tareas del alumno en formato .ics, en hora de
 * Madrid, para suscribirse desde Google Calendar (Añadir calendario → Desde URL). Puro.
 */

export type FeedEntry = {
  id: string;
  title: string;
  date: string;
  endDate: string;
  start: string;
  end: string;
  notes: string;
  kind: string;
  /** Nombre de la asignatura. */
  subject: string;
  updatedAt: string;
};

const KINDS: Record<string, string> = { exam: 'Examen', task: 'Tarea', study: 'Estudio', personal: 'Personal' };

const MADRID_TZ = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Madrid',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

const escapeText = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compactDay = (day: string) => day.replace(/-/g, '');
const utcStamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Pliega una línea en trozos de 75 bytes como mucho (sin partir caracteres). */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const max = out.length ? 74 : 75; // las siguientes empiezan con un espacio
    if (size + bytes > max) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join('\r\n ');
}

function eventLines(entry: FeedEntry, stamp: string): string[] {
  const lines = ['BEGIN:VEVENT', `UID:${entry.id}@norte-student`, `DTSTAMP:${stamp}`];
  const modified = Date.parse(entry.updatedAt);
  if (!Number.isNaN(modified)) lines.push(`LAST-MODIFIED:${utcStamp(new Date(modified))}`);
  if (!entry.start) {
    lines.push(`DTSTART;VALUE=DATE:${compactDay(entry.date)}`, `DTEND;VALUE=DATE:${compactDay(nextDay(entry.endDate || entry.date))}`);
  } else {
    lines.push(`DTSTART;TZID=Europe/Madrid:${compactDay(entry.date)}T${entry.start.replace(':', '')}00`);
    const lastDay = entry.endDate || entry.date;
    const endsLater = entry.end && (lastDay > entry.date || entry.end > entry.start);
    lines.push(endsLater ? `DTEND;TZID=Europe/Madrid:${compactDay(lastDay)}T${entry.end.replace(':', '')}00` : 'DURATION:PT1H');
  }
  lines.push(`SUMMARY:${escapeText(entry.title)}`);
  const kind = KINDS[entry.kind] ?? 'Bloque';
  const head = entry.subject && entry.subject !== 'General' ? `${kind} · ${entry.subject}` : kind;
  lines.push(`DESCRIPTION:${escapeText(entry.notes ? `${head}\n\n${entry.notes}` : head)}`);
  lines.push(`CATEGORIES:${escapeText(kind)}`, 'END:VEVENT');
  return lines;
}

/** El calendario .ics (líneas con CRLF, como pide el formato). */
export function buildIcs(entries: FeedEntry[], now: Date): string {
  const stamp = utcStamp(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Norte Student//Agenda//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Norte Student',
    'X-WR-TIMEZONE:Europe/Madrid',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    ...MADRID_TZ,
    ...entries.flatMap(entry => eventLines(entry, stamp)),
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
