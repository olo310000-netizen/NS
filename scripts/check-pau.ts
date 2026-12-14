/**
 * npm run check:pau
 * Comprueba web/pau-data: esquema, ids únicos, rutas que existen, sin duplicados,
 * cada ejercicio con su examen, índice correcto y datos al día con las fuentes.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findProblems } from './pau-check.ts';
import { generatePauFiles, PAU_DATA_DIR, ROOT } from './build-pau-data.ts';

const dir = join(ROOT, PAU_DATA_DIR);
const read = (name: string) => readFileSync(join(dir, name), 'utf8');
const names = existsSync(dir) ? readdirSync(dir).filter(name => name.endsWith('.json')) : [];

const problems: string[] = [];
if (!names.includes('index.json')) problems.push(`Falta ${PAU_DATA_DIR}/index.json: ejecuta npm run build:pau`);

const files = new Map<string, unknown>();
for (const name of names.filter(name => name !== 'index.json')) {
  try {
    files.set(name, JSON.parse(read(name)));
  } catch {
    problems.push(`${name}: no es un JSON válido`);
  }
}
let index: unknown = null;
try {
  if (names.includes('index.json')) index = JSON.parse(read('index.json'));
} catch {
  problems.push('index.json: no es un JSON válido');
}
if (index !== null) problems.push(...findProblems(index, files, path => existsSync(join(ROOT, 'web', path))));

// Al día: lo que hay en disco es justo lo que generan las fuentes.
const generated = await generatePauFiles();
const stale = [
  ...[...generated].filter(([name, content]) => !names.includes(name) || read(name) !== content).map(([name]) => name),
  ...names.filter(name => !generated.has(name)),
];
if (stale.length) problems.push(`No están al día con las fuentes (ejecuta npm run build:pau): ${stale.join(', ')}`);

if (problems.length) {
  console.error(`check:pau: ${problems.length} problemas`);
  for (const problem of problems.slice(0, 60)) console.error(`- ${problem}`);
  if (problems.length > 60) console.error(`… y ${problems.length - 60} más`);
  process.exit(1);
}
const data = [...files.values()] as { exams: unknown[]; exercises: unknown[] }[];
const exams = data.reduce((sum, subject) => sum + subject.exams.length, 0);
const exercises = data.reduce((sum, subject) => sum + subject.exercises.length, 0);
console.log(`check:pau: todo correcto. ${files.size} asignaturas, ${exams} exámenes, ${exercises} ejercicios.`);
