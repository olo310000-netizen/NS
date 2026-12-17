import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fixLatexBreaks,
  generateMessages,
  levelText,
  normalizeCorrection,
  normalizeGenerated,
  normalizeSheet,
  planMessages,
  sheetMessages,
  STUDY_MARKERS,
} from './study.ts';

const PARTS = [
  { label: 'Ejercicio 1', points: 2.5 },
  { label: 'Ejercicio 2', points: 2.5 },
  { label: 'Ejercicio 3', points: 2.5 },
  { label: 'Ejercicio 4', points: 2.5 },
];
const statement = (n: number) => `Ejercicio ${n}. Calcula la derivada de $f(x) = x^${n}$ y estudia su monotonía.`;

test('generados: uno por parte; si faltan, los puntos se reparten hasta 10; los vacíos no cuentan', () => {
  const output = {
    ejercicios: [
      { tema: 'Derivadas', enunciado: statement(1), solucion: 'Sol 1', criterios: 'Crit 1' },
      { tema: 'Derivadas', enunciado: 'corto', solucion: '', criterios: '' },
      { tema: 'Integrales', enunciado: statement(2), solucion: 'Sol 2', criterios: 'Crit 2' },
    ],
  };
  const list = normalizeGenerated(output, PARTS);
  assert.equal(list.length, 2);
  assert.deepEqual(
    list.map(e => e.part),
    ['Ejercicio 1', 'Ejercicio 2'],
  );
  assert.equal(list[0].points + list[1].points, 10);
  assert.deepEqual(normalizeGenerated({ nada: 1 }, PARTS), []);
  assert.deepEqual(normalizeGenerated(null, PARTS), []);
  // Nunca más que partes.
  const many = { ejercicios: [1, 2, 3, 4, 5, 6].map(n => ({ tema: '', enunciado: statement(n), solucion: '', criterios: '' })) };
  assert.equal(normalizeGenerated(many, PARTS).length, 4);
});

test('generados: arregla los saltos de línea de LaTeX que se pierden en el JSON', () => {
  // El modelo escribe «\\» en el JSON para el salto de línea de LaTeX: llega como una sola barra.
  const broken = 'Resuelve el sistema $$\\begin{cases} x + y = 2 \\ x - y = 0 \\end{cases}$$ y la matriz $\\begin{pmatrix} 1 & 2 \\ 3 & 4 \\end{pmatrix}$.';
  const [exercise] = normalizeGenerated({ ejercicios: [{ tema: '', enunciado: broken, solucion: broken, criterios: '' }] }, PARTS.slice(0, 1));
  const fixed = 'Resuelve el sistema $$\\begin{cases} x + y = 2 \\\\ x - y = 0 \\end{cases}$$ y la matriz $\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$.';
  assert.equal(exercise.statement, fixed);
  assert.equal(exercise.solution, fixed);
  // Lo que ya está bien no se toca.
  const [ok] = normalizeGenerated(
    { ejercicios: [{ tema: '', enunciado: fixed + ' Y $\\frac{a}{b}$, \\, espacio.', solucion: '', criterios: '' }] },
    PARTS.slice(0, 1),
  );
  assert.equal(ok.statement, fixed + ' Y $\\frac{a}{b}$, \\, espacio.');
  // «\\\\end» (cuatro barras en el JSON) también llega mal: es «\\end».
  const [ends] = normalizeGenerated(
    { ejercicios: [{ tema: '', enunciado: 'Sea $\\begin{cases} x = 1 \\\\ y = 2 \\\\end{cases}$ el sistema dado.', solucion: '', criterios: '' }] },
    PARTS.slice(0, 1),
  );
  assert.equal(ends.statement, 'Sea $\\begin{cases} x = 1 \\\\ y = 2 \\end{cases}$ el sistema dado.');
  // Un «$» dentro del entorno no se toma como patrón de reemplazo.
  assert.equal(fixLatexBreaks('$$\\begin{array}{c} \\text{$$&} \\ b \\end{array}$$'), '$$\\begin{array}{c} \\text{$$&} \\\\ b \\end{array}$$');
});

test('corrección: nota con decimales (también con coma), nunca más que los puntos ni menos de 0', () => {
  assert.deepEqual(normalizeCorrection({ nota: 1.26, bien: 'a', falla: 'b', consejo: 'c' }, 2.5), { score: 1.3, good: 'a', wrong: 'b', tip: 'c' });
  assert.equal(normalizeCorrection({ nota: '2,25', bien: '', falla: '', consejo: '' }, 2.5)?.score, 2.3);
  assert.equal(normalizeCorrection({ nota: 9, bien: '', falla: '', consejo: '' }, 2.5)?.score, 2.5);
  assert.equal(normalizeCorrection({ nota: -1, bien: '', falla: '', consejo: '' }, 2.5)?.score, 0);
  assert.equal(normalizeCorrection({ bien: 'sin nota' }, 2.5), null);
  assert.equal(normalizeCorrection('texto', 2.5), null);
});

test('hoja entera: cada ejercicio por su número; los que no están en la foto, aparte; la nota no pasa de sus puntos', () => {
  const items = [
    { number: 1, points: 2.5 },
    { number: 3, points: 2.5 },
    { number: 4, points: 5 },
  ];
  const sheet = normalizeSheet(
    {
      ejercicios: [
        { numero: 3, encontrada: true, leido: 'x = 2', nota: 4, bien: 'a', falla: 'b', consejo: 'c' },
        { numero: '1', encontrada: true, leido: 'Derivo', nota: '1,26', bien: '', falla: '', consejo: '' },
        { numero: 4, encontrada: false, leido: '', nota: 0, bien: '', falla: '', consejo: '' },
        { numero: 9, encontrada: true, leido: 'otro', nota: 1, bien: '', falla: '', consejo: '' },
        { numero: 1, encontrada: true, leido: 'repetido', nota: 0, bien: '', falla: '', consejo: '' },
      ],
    },
    items,
  );
  assert.deepEqual(sheet.found.get(1), { score: 1.3, good: '', wrong: '', tip: '', read: 'Derivo' });
  assert.deepEqual(sheet.found.get(3), { score: 2.5, good: 'a', wrong: 'b', tip: 'c', read: 'x = 2' });
  assert.deepEqual(sheet.missing, [4]);
  assert.deepEqual(normalizeSheet('nada', items), { found: new Map(), missing: [1, 3, 4] });
});

test('hoja entera: las instrucciones llevan cada ejercicio con su número y puntos, y las fotos al final', () => {
  const photos = ['data:image/jpeg;base64,/9j/AAAA', 'data:image/jpeg;base64,/9j/BBBB'];
  const messages = sheetMessages(
    [
      { number: 2, target: { kind: 'ia', subjectName: 'Matemáticas II', part: 'Ejercicio 2', points: 2.5, statement: statement(2), solution: 'Sol', criteria: 'Crit' } },
      { number: 4, target: { kind: 'ia', subjectName: 'Matemáticas II', part: 'Ejercicio 4', points: 2.5, statement: statement(4), solution: '', criteria: '' } },
    ],
    photos,
  );
  const system = messages[0].content as string;
  assert.ok(system.startsWith(STUDY_MARKERS.sheet));
  const parts = messages[1].content as { type: string; text?: string; image_url?: { url: string } }[];
  const text = parts.flatMap(p => (p.text ? [p.text] : [])).join('\n');
  assert.match(text, /EJERCICIO 2 \(Ejercicio 2 · 2,5 puntos\)/);
  assert.match(text, /EJERCICIO 4 /);
  assert.deepEqual(
    parts.slice(-2).map(p => p.image_url?.url),
    photos,
  );
});

test('niveles: 8 es la PAU; en 1.º, el de un examen de 1.º', () => {
  assert.match(levelText(8), /PAU de Andalucía/);
  assert.match(levelText(10), /más difícil que la PAU/);
  assert.match(levelText(8, 1), /1\.º/);
  assert.doesNotMatch(levelText(9, 1), /PAU/);
  const [system] = generateMessages({ subjectName: 'Física', course: 2, topics: ['Ondas'], level: 8, parts: PARTS, goal: 'la PAU' });
  assert.ok(String(system.content).startsWith(STUDY_MARKERS.generate));
  assert.match(String(system.content), /Escribe exactamente 4 ejercicios/);
});

test('plan: días disponibles y, si el plan acaba antes del examen, sin repaso final', () => {
  const request = { goal: 'pau' as const, subject: 'fisica', topics: ['Ondas'], examDate: '2027-06-01', minutesPerDay: 60, start: '17:00', restDays: [], notes: '' };
  const [far] = planMessages(request, { subjectName: 'Física', days: ['2026-12-16', '2026-12-17'], today: '2026-12-16' });
  assert.match(String(far.content), /2026-12-16 \(miércoles\)/);
  assert.match(String(far.content), /nada de repaso final/);
  const [close] = planMessages({ ...request, examDate: '2026-12-18' }, { subjectName: 'Física', days: ['2026-12-16', '2026-12-17'], today: '2026-12-16' });
  assert.match(String(close.content), /Los últimos días antes del examen, repaso/);
});

test('plan: el texto libre del alumno y, al pedir cambios, los ajustes que puede tocar', () => {
  const request = { goal: 'pau' as const, subject: 'matematicas', topics: ['Derivadas'], examDate: '2026-12-21', minutesPerDay: 60, start: '17:00', restDays: [6], notes: 'Solo «por partes»' };
  const [system] = planMessages(request, { subjectName: 'Matemáticas II', days: ['2026-12-16'], today: '2026-12-16' });
  assert.match(String(system.content), /Lo que pide el alumno[^\n]*«Solo "por partes"»/);
  assert.doesNotMatch(String(system.content), /ajustes/);
  const messages = planMessages(request, {
    subjectName: 'Matemáticas II',
    days: ['2026-12-16', '2026-12-17'],
    allDays: ['2026-12-16', '2026-12-17', '2026-12-19'],
    today: '2026-12-16',
    changes: 'Añade integrales',
    previous: [{ date: '2026-12-16', title: 'Teoría: Derivadas' }],
    options: ['Derivadas', 'Integrales'],
  });
  const text = String(messages[0].content);
  assert.match(text, /2026-12-19 \(sábado, descanso\)/);
  assert.match(text, /"ajustes"/);
  assert.match(text, /Temas de la asignatura: Derivadas; Integrales/);
  assert.match(String(messages[1].content), /Añade integrales/);
});
