/**
 * npm run build:pau
 * Genera web/pau-data/ (index.json y un archivo por asignatura) a partir de las fuentes
 * antiguas (ver pau-sources.ts). No edites web/pau-data a mano: cambia las fuentes y
 * vuelve a ejecutarlo. `npm run check:pau` avisa si los datos no están al día.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { ZodType } from 'zod';
import { pauIndexSchema, pauSubjectDataSchema } from '../src/lib/pau-model.ts';
import { subjectIds } from '../src/lib/subjects.ts';
import { buildPauData } from './pau-convert.ts';
import { loadLegacy } from './pau-sources.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PAU_DATA_DIR = 'web/pau-data';

/** JSON con una sangría mínima: se puede revisar en git y pesa poco más que sin ella. */
export const serialize = (value: unknown) => JSON.stringify(value, null, 1) + '\n';

export function schemaProblems(name: string, schema: ZodType, value: unknown): string[] {
  const result = schema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map(issue => `${name}: ${issue.path.join('.') || '(raíz)'}: ${issue.message}`);
}

/** Contenido de cada archivo de web/pau-data (nombre → texto), ya validado con el esquema. */
export async function generatePauFiles(root = ROOT): Promise<Map<string, string>> {
  const { catalog, extras } = await loadLegacy(root);
  const data = buildPauData(catalog, extras, subjectIds);
  const problems = [
    ...schemaProblems('index.json', pauIndexSchema, data.index),
    ...data.subjects.flatMap(subject => schemaProblems(`${subject.subject}.json`, pauSubjectDataSchema, subject)),
  ];
  if (problems.length) throw new Error(`Los datos generados no cumplen el esquema:\n${problems.slice(0, 20).join('\n')}`);
  const files = new Map([['index.json', serialize(data.index)]]);
  for (const subject of data.subjects) files.set(`${subject.subject}.json`, serialize(subject));
  return files;
}

async function main() {
  const files = await generatePauFiles();
  const dir = join(ROOT, PAU_DATA_DIR);
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) if (name.endsWith('.json') && !files.has(name)) rmSync(join(dir, name));
  for (const [name, content] of files) writeFileSync(join(dir, name), content);
  const kb = [...files.values()].reduce((sum, content) => sum + Buffer.byteLength(content), 0) / 1024;
  console.log(`web/pau-data: ${files.size} archivos, ${Math.round(kb)} KB.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
