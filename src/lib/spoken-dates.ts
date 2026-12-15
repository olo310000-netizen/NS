/**
 * Fechas y horas dichas en voz alta («mañana», «el jueves», «el 20 de enero», «a las nueve y
 * media»), para «Añadir por voz» en la Agenda. Puro y sin dependencias: los días son
 * 'AAAA-MM-DD' (el de hoy, en hora de Madrid, lo pone quien llama) y se cuentan en UTC, así
 * que el cambio de hora no mueve nada.
 */

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const UNITS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  primero: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiun: 21,
  veintiuno: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
};

/** Sin tildes, en minúsculas y con los espacios justos. */
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

const NUMBER = '(\\d{1,2}|treinta y una?o?|treinta y un|[a-z]+)';

/** Un número del 1 al 31, en cifras o con palabras («veintitrés», «treinta y uno», «primero»). */
export function spokenNumber(text: string): number | null {
  const word = plain(text);
  if (/^\d{1,2}$/.test(word)) return Number(word);
  if (/^treinta y (un|uno|una)$/.test(word)) return 31;
  return UNITS[word] ?? null;
}

const toDate = (day: string) => new Date(day + 'T12:00:00Z');
const toDay = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (day: string, days: number) => {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + days);
  return toDay(date);
};

/** La fecha si existe (sin 30 de febrero). */
function makeDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? toDay(date) : null;
}

/** El siguiente día del mes `day` a partir de hoy (incluido). */
function nextMonthDay(today: string, day: number): string | null {
  if (day < 1 || day > 31) return null;
  const [year, month] = today.split('-').map(Number);
  for (let i = 0; i < 13; i++) {
    const found = makeDay(year + Math.floor((month - 1 + i) / 12), ((month - 1 + i) % 12) + 1, day);
    if (found && found >= today) return found;
  }
  return null;
}

/**
 * El día que se dice, o null si no es una fecha concreta («la semana que viene», «pronto»).
 * - «el jueves», «este jueves», «el próximo jueves»: el siguiente jueves (si hoy es jueves, el de la semana que viene).
 * - «el jueves de la semana que viene»: el jueves de la semana siguiente (de lunes a domingo).
 * - «el 20», «el día 20»: el siguiente día 20 (hoy incluido).
 * - «el 20 de enero», «el 20/1»: ese día este año o, si ya ha pasado, el que viene.
 */
export function resolveSpokenDate(text: string, today: string): string | null {
  // «de la mañana» y «por la mañana» son horas, no el día de mañana.
  const said = plain(text)
    .replace(/\b(de|por) la manana\b/g, '')
    .trim();
  if (!said) return null;
  if (/\bpasado manana\b/.test(said)) return addDays(today, 2);
  if (/\bmanana\b/.test(said)) return addDays(today, 1);
  if (/\bhoy\b/.test(said)) return today;

  const ahead = new RegExp(`\\b(?:dentro de|en|de aqui a) ${NUMBER} (dias?|semanas?)\\b`).exec(said);
  if (ahead) {
    const count = spokenNumber(ahead[1]);
    if (count) return addDays(today, count * (ahead[2].startsWith('semana') ? 7 : 1));
  }

  const dayMonth = new RegExp(`\\b${NUMBER} de (${MONTHS.join('|')}|setiembre)\\b`).exec(said);
  const slash = /\b(\d{1,2})\/(\d{1,2})\b/.exec(said);
  if (dayMonth || slash) {
    const day = dayMonth ? spokenNumber(dayMonth[1]) : Number(slash![1]);
    const month = dayMonth ? (dayMonth[2] === 'setiembre' ? 9 : MONTHS.indexOf(dayMonth[2]) + 1) : Number(slash![2]);
    if (!day || month < 1 || month > 12) return null;
    const year = Number(today.slice(0, 4));
    const thisYear = makeDay(year, month, day);
    if (!thisYear) return null;
    return thisYear >= today ? thisYear : makeDay(year + 1, month, day);
  }

  // «el lunes 21», «el día 20», «el 20», «el veinte».
  for (const number of said.matchAll(new RegExp(`\\b(?:el|dia|${WEEKDAYS.join('|')}) (?:dia )?${NUMBER}\\b`, 'g'))) {
    const value = spokenNumber(number[1]);
    if (value !== null) return nextMonthDay(today, value);
  }
  if (/^\d{1,2}$/.test(said)) return nextMonthDay(today, Number(said));

  const weekday = new RegExp(`\\b(${WEEKDAYS.join('|')})\\b`).exec(said);
  if (weekday) {
    const target = WEEKDAYS.indexOf(weekday[1]);
    const current = toDate(today).getUTCDay();
    if (/\b(de|en) la (semana que viene|proxima semana|semana siguiente)\b/.test(said)) {
      const nextMonday = addDays(today, 7 - ((current + 6) % 7));
      return addDays(nextMonday, (target + 6) % 7);
    }
    return addDays(today, (target - current + 7) % 7 || 7);
  }
  return null;
}

/**
 * La hora que se dice («a las 9», «a las nueve y media», «a las 16:30», «a las 5 de la
 * tarde»), en 'HH:MM', o null. Sin «de la mañana», de la 1 a las 7 se entiende por la tarde.
 */
export function parseSpokenTime(text: string): string | null {
  const said = plain(text);
  const found = new RegExp(
    `\\ba (?:las|la) ${NUMBER}(?:[:.](\\d{2}))?( y media| y cuarto| menos cuarto)?( de la manana| de la tarde| de la noche| del mediodia)?`,
  ).exec(said);
  if (!found) return null;
  let hour = spokenNumber(found[1]);
  if (hour === null || hour > 23) return null;
  let minute = found[2] ? Number(found[2]) : 0;
  if (minute > 59) return null;
  if (found[3] === ' y media') minute = 30;
  else if (found[3] === ' y cuarto') minute = 15;
  else if (found[3] === ' menos cuarto') {
    minute = 45;
    hour = (hour + 23) % 24;
  }
  const part = found[4]?.trim();
  if ((part === 'de la tarde' || part === 'de la noche') && hour < 12) hour += 12;
  else if (!part && hour >= 1 && hour <= 7) hour += 12;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
