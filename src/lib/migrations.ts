/**
 * El Worker aplica el esquema solo, porque Workers Builds no ejecuta schema.sql.
 *
 * 1. Todas las sentencias de schema.sql (tienen que ser CREATE … IF NOT EXISTS): crean
 *    lo que falte y no tocan lo que ya existe.
 * 2. Las migraciones de MIGRATIONS (lo que no se puede repetir, como ALTER TABLE … ADD
 *    COLUMN): cada una se aplica una sola vez y queda apuntada en la tabla migrations.
 *
 * Se hace una vez por instancia del Worker, antes de la primera petición que usa D1.
 */

import { TEMPLATE_2BA } from './class-template-2ba.ts';

/** Texto entre comillas simples para SQL. */
const sqlText = (text: string) => `'${text.replace(/'/g, "''")}'`;

/** Una migración que no se puede repetir. Nunca cambies ni quites una ya publicada: añade otra. */
export type Migration = { id: string; statements: string[] };

export const MIGRATIONS: readonly Migration[] = [
  {
    // Profesor IA: tarjetas de ejercicios de cada respuesta y el ejercicio de la conversación («Seguir en el chat»).
    id: '2026-12-ia-tarjetas',
    statements: [
      "ALTER TABLE ai_messages ADD COLUMN cards TEXT DEFAULT '' NOT NULL",
      "ALTER TABLE ai_conversations ADD COLUMN exercise TEXT DEFAULT '' NOT NULL",
    ],
  },
  {
    // Profesor IA: fotos de cada día, con su propio cupo (AI_LIMITS.photo.dailyLimit).
    id: '2026-12-ia-fotos',
    statements: ['ALTER TABLE ai_usage ADD COLUMN photos INTEGER DEFAULT 0 NOT NULL'],
  },
  {
    // Transcripción con Gemini por etapas (src/lib/ai/transcribe-store.ts). Lo transcrito de
    // noche con Workers AI se queda como primera transcripción y pasa a la segunda (comparar);
    // lo que falló o quedó a medias vuelve a la primera con los intentos a cero.
    id: '2026-12-transcripcion-gemini',
    statements: [
      "ALTER TABLE exercise_transcriptions ADD COLUMN stage TEXT DEFAULT 'primera' NOT NULL",
      'ALTER TABLE exercise_transcriptions ADD COLUMN exam TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN pdf TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN label TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN lease TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN text2 TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN model2 TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN agreement REAL',
      'ALTER TABLE exercise_transcriptions ADD COLUMN review TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN review_model TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN tokens INTEGER DEFAULT 0 NOT NULL',
      "UPDATE exercise_transcriptions SET stage = 'segunda', attempts = 0 WHERE status IN ('hecho', 'dudoso') AND text IS NOT NULL",
      "UPDATE exercise_transcriptions SET stage = 'primera', attempts = 0, status = CASE WHEN status = 'error' THEN 'error' ELSE 'pendiente' END WHERE NOT (status IN ('hecho', 'dudoso') AND text IS NOT NULL)",
      'CREATE INDEX IF NOT EXISTS exercise_transcriptions_stage ON exercise_transcriptions(stage, queue)',
      'CREATE INDEX IF NOT EXISTS exercise_transcriptions_exam ON exercise_transcriptions(exam)',
      // Para que el repaso de cada minuto (los que se han quedado sin intentos) no lea toda la tabla.
      'CREATE INDEX IF NOT EXISTS exercise_transcriptions_sweep ON exercise_transcriptions(stage, attempts)',
    ],
  },
  {
    // Revisión repartida: Gemma 4 31B y los Flash-Lite hacen otra transcripción de los dudosos
    // (text3, o text2 si falta) y 3.8 Flash solo Dibujo y lo que siga sin resolver. tried: los
    // modelos que ya han fallado con ese ejercicio en la revisión (',lite31,gemma31,').
    id: '2026-12-revision-repartida',
    statements: [
      'ALTER TABLE exercise_transcriptions ADD COLUMN text3 TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN model3 TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN agreement3 REAL',
      "ALTER TABLE exercise_transcriptions ADD COLUMN tried TEXT DEFAULT '' NOT NULL",
      // «Muy corta», pero dos transcripciones iguales: está bien (en Arte, «2. Francisco de Goya.»).
      `UPDATE exercise_transcriptions SET status = 'hecho', note = NULL,
         stage = CASE WHEN stage = 'revision' AND subject <> 'dibujo' THEN 'fin' ELSE stage END
       WHERE status = 'dudoso' AND note = 'muy corta'
         AND ((text IS NOT NULL AND trim(text) = trim(text2)) OR (review IS NOT NULL AND (trim(review) = trim(text) OR trim(review) = trim(text2))))`,
      // Lo que acabó dudoso o con error sin que nadie lo revisara (el servicio falló) vuelve a la revisión.
      "UPDATE exercise_transcriptions SET stage = 'revision', attempts = 0, lease = NULL WHERE stage = 'fin' AND status IN ('dudoso', 'error') AND review IS NULL AND images <> '[]'",
      // Los intentos de la revisión vuelven a empezar con el reparto nuevo.
      "UPDATE exercise_transcriptions SET attempts = 0 WHERE stage = 'revision'",
    ],
  },
  {
    // Tipos de ejercicio (src/lib/pau-types.ts): topics, los temas del ejercicio que tienen lista
    // ('[]' si ninguno; null si aún no se ha mirado); types, el resultado ([{topic, type}]; '[]' si
    // no encaja ninguno o ha fallado). types_lists, la firma de las listas con que se preparó cada
    // asignatura, y types_ready = 0 si hay que volver a mirar sus temas.
    id: '2026-12-tipos-de-ejercicio',
    statements: [
      'ALTER TABLE exercise_transcriptions ADD COLUMN topics TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN types TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN types_model TEXT',
      'ALTER TABLE exercise_transcriptions ADD COLUMN types_attempts INTEGER DEFAULT 0 NOT NULL',
      'ALTER TABLE exercise_transcriptions ADD COLUMN types_lease TEXT',
      'ALTER TABLE transcription_subjects ADD COLUMN types_lists TEXT',
      'ALTER TABLE transcription_subjects ADD COLUMN types_ready INTEGER DEFAULT 0 NOT NULL',
      // Solo los que faltan por clasificar: cuando no queda ninguno, mirar la cola no lee nada.
      `CREATE INDEX IF NOT EXISTS exercise_transcriptions_types ON exercise_transcriptions(queue)
         WHERE types IS NULL AND topics IS NOT NULL AND topics <> '[]' AND status = 'hecho' AND stage = 'fin'`,
      // La Biblioteca pide los enunciados de una asignatura: que lea solo los suyos.
      'CREATE INDEX IF NOT EXISTS exercise_transcriptions_subject ON exercise_transcriptions(subject, stage, status)',
    ],
  },
  {
    // Plan de estudio: lo que especifica el alumno en texto libre («solo integrales indefinidas»).
    id: '2026-12-plan-texto-libre',
    statements: ["ALTER TABLE study_plans ADD COLUMN notes TEXT DEFAULT '' NOT NULL"],
  },
  {
    // Notas por criterios: cada nota puede ser de una prueba de la configuración (test) y
    // llevar sus propios criterios (la subida por tema: los temas que sube), en JSON.
    id: '2026-12-notas-pruebas',
    statements: [
      "ALTER TABLE grade_items ADD COLUMN test TEXT DEFAULT '' NOT NULL",
      "ALTER TABLE grade_items ADD COLUMN criteria TEXT DEFAULT '[]' NOT NULL",
    ],
  },
  {
    // Primera plantilla de clase (2BA). Si ya existe, no se toca: se cambia desde /admin.
    id: '2026-12-plantilla-2ba',
    statements: [
      `INSERT OR IGNORE INTO class_templates (code, name, data, version, updated_at) VALUES ('2BA', ${sqlText(TEMPLATE_2BA.name)}, ${sqlText(
        JSON.stringify(TEMPLATE_2BA),
      )}, 1, '2026-12-17T00:00:00.000Z')`,
    ],
  },
  {
    // Calendario: eventos de Google que se han quedado en la agenda aunque Google ya no los
    // devuelve (calendario vacío o con muchos menos de golpe): se quitan solo si el alumno lo pide.
    id: '2026-12-calendario-aviso',
    statements: ['ALTER TABLE calendar_imports ADD COLUMN held INTEGER DEFAULT 0 NOT NULL'],
  },
];

/** Las sentencias de schema.sql, sin comentarios. */
export function schemaStatements(sql: string): string[] {
  return sql
    .split('\n')
    .map(line => line.replace(/--.*$/, ''))
    .join('\n')
    .split(';')
    .map(statement => statement.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

/** true si la sentencia se puede repetir sin cambiar nada. */
export function isIdempotent(statement: string): boolean {
  return /^CREATE (TABLE|(UNIQUE )?INDEX|TRIGGER|VIEW) IF NOT EXISTS /i.test(statement);
}

export async function migrate(db: D1Database, schema: string, migrations: readonly Migration[] = MIGRATIONS): Promise<void> {
  const statements = schemaStatements(schema);
  const unsafe = statements.find(statement => !isIdempotent(statement));
  if (unsafe) throw new Error('schema.sql solo puede tener CREATE … IF NOT EXISTS: ' + unsafe.slice(0, 80));
  await db.batch(statements.map(statement => db.prepare(statement)));
  if (!migrations.length) return;
  const applied = async () => new Set((await db.prepare('SELECT id FROM migrations').all<{ id: string }>()).results.map(row => row.id));
  const done = await applied();
  for (const migration of migrations) {
    if (done.has(migration.id)) continue;
    try {
      // El INSERT va primero: si otra instancia ya la ha aplicado, falla y no se ejecuta nada.
      await db.batch([
        db.prepare('INSERT INTO migrations (id, applied_at) VALUES (?, ?)').bind(migration.id, new Date().toISOString()),
        ...migration.statements.map(statement => db.prepare(statement)),
      ]);
    } catch (error) {
      if (!(await applied()).has(migration.id)) throw error;
    }
  }
}

let ready: Promise<void> | undefined;

/** Aplica el esquema la primera vez; las siguientes no hace nada. Si falla, se reintenta en la próxima petición. */
export function ensureSchema(db: D1Database, schema: string): Promise<void> {
  ready ??= migrate(db, schema).catch(error => {
    ready = undefined;
    throw error;
  });
  return ready;
}
