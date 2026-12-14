/**
 * zod con los mensajes de error en español, para todo lo que puede llegar al estudiante.
 * Importa `* as z` de aquí (no de 'zod') en los esquemas de la app: así siempre está configurado.
 * Los mensajes propios de cada esquema (`.min(1, 'Ponle un título.')`, `{ error: … }`) mandan
 * sobre estos, que son el último recurso.
 */
// `import * as z` (y no `import { z }`): así el empaquetador deja fuera lo que no se usa,
// como los idiomas de zod (cientos de KB en el navegador).
import * as z from 'zod';

type Field = { label: string; female?: boolean; plural?: boolean };

/** Nombre de cada campo, por su clave. Las claves que no están aquí se llaman «el texto», «el número» o «los datos». */
const FIELDS: Record<string, Field> = {
  title: { label: 'el título' },
  subject: { label: 'la asignatura', female: true },
  date: { label: 'la fecha', female: true },
  endDate: { label: 'el último día' },
  start: { label: 'la hora de inicio', female: true },
  end: { label: 'la hora final', female: true },
  time: { label: 'la hora', female: true },
  notes: { label: 'las notas', female: true, plural: true },
  kind: { label: 'el tipo' },
  status: { label: 'el estado' },
  term: { label: 'el trimestre' },
  course: { label: 'el curso' },
  track: { label: 'la modalidad', female: true },
  ids: { label: 'las asignaturas', female: true, plural: true },
  id: { label: 'el identificador' },
  name: { label: 'el nombre' },
  mark: { label: 'la nota', female: true },
  weight: { label: 'el peso' },
  category: { label: 'la categoría', female: true },
  url: { label: 'la dirección', female: true },
  question: { label: 'la pregunta', female: true },
  message: { label: 'el mensaje' },
  content: { label: 'el mensaje' },
  value: { label: 'el valor' },
  confirm: { label: 'la confirmación', female: true },
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function fieldOf(path: readonly PropertyKey[] | undefined, origin: string | undefined): Field {
  const key = [...(path ?? [])].reverse().find(part => typeof part === 'string') as string | undefined;
  if (key && FIELDS[key]) return FIELDS[key];
  if (origin === 'string') return { label: 'el texto' };
  if (origin === 'number') return { label: 'el número' };
  return { label: 'los datos', plural: true };
}

type RawIssue = {
  code?: string;
  path?: PropertyKey[];
  input?: unknown;
  origin?: string;
  maximum?: unknown;
  minimum?: unknown;
  inclusive?: boolean;
};

export function spanishError(issue: RawIssue): string {
  const field = fieldOf(issue.path, issue.origin);
  const missing = field.plural ? 'Faltan' : 'Falta';
  const check = `Revisa ${field.label}`;
  switch (issue.code) {
    case 'invalid_type':
      if (issue.input === undefined || issue.input === null) return field.label === 'los datos' ? 'Faltan datos.' : `${missing} ${field.label}.`;
      return check + '.';
    case 'too_small':
      if (issue.origin === 'string') return Number(issue.minimum) <= 1 ? `${missing} ${field.label}.` : `${capital(field.label)} ${field.plural ? 'son' : 'es'} demasiado ${field.female ? 'corta' : 'corto'}${field.plural ? 's' : ''}: al menos ${issue.minimum} caracteres.`;
      if (issue.origin === 'array' || issue.origin === 'set') return `Faltan elementos: al menos ${issue.minimum}.`;
      if (issue.origin === 'number') return `${check}: tiene que ser ${issue.inclusive === false ? 'más de' : 'al menos'} ${issue.minimum}.`;
      return check + '.';
    case 'too_big':
      if (issue.origin === 'string') return `${capital(field.label)} ${field.plural ? 'son' : 'es'} demasiado ${field.female ? 'larga' : 'largo'}${field.plural ? 's' : ''}: como mucho ${issue.maximum} caracteres.`;
      if (issue.origin === 'array' || issue.origin === 'set') return `Demasiados elementos: como mucho ${issue.maximum}.`;
      if (issue.origin === 'number') return `${check}: tiene que ser ${issue.inclusive === false ? 'menos de' : 'como mucho'} ${issue.maximum}.`;
      return check + '.';
    case 'invalid_value':
      if (issue.input === undefined) return `${missing} ${field.label}.`;
      return `${check}: esa opción no es válida.`;
    case 'unrecognized_keys':
      return 'Hay datos que no se esperaban.';
    default:
      return check + '.';
  }
}

z.config({ customError: issue => spanishError(issue as RawIssue) });

export * from 'zod';
