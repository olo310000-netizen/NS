import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isIdempotent, migrate, schemaStatements } from './migrations.ts';
import { schemaSql, testDb } from './test-d1.ts';

const tables = (db: ReturnType<typeof testDb>) =>
  db.sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
    .all()
    .map(row => row.name);

test('schema.sql solo tiene sentencias que se pueden repetir', () => {
  const statements = schemaStatements(schemaSql());
  assert.ok(statements.length >= 10);
  for (const statement of statements) assert.ok(isIdempotent(statement), statement.slice(0, 60));
});

test('schemaStatements quita comentarios y separa por ;', () => {
  assert.deepEqual(schemaStatements('-- hola\nCREATE TABLE IF NOT EXISTS a (x);\n--> statement-breakpoint\nCREATE INDEX IF NOT EXISTS i ON a(x); -- fin'), [
    'CREATE TABLE IF NOT EXISTS a (x)',
    'CREATE INDEX IF NOT EXISTS i ON a(x)',
  ]);
});

test('una base vacía queda con todas las tablas', async () => {
  const db = testDb();
  await migrate(db, schemaSql());
  for (const name of ['entries', 'progress', 'settings', 'sessions', 'grade_items', 'subject_grading', 'migrations', 'ai_usage', 'ai_conversations', 'ai_messages']) {
    assert.ok(tables(db).includes(name), name);
  }
});

test('aplicarlo otra vez no borra ni duplica nada', async () => {
  const db = testDb();
  await migrate(db, schemaSql());
  await db.prepare("INSERT INTO settings (user_id, key, value) VALUES ('u', 'bach_track', 'ciencias')").run();
  await migrate(db, schemaSql());
  await migrate(db, schemaSql());
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM settings').first('n'), 1);
});

test('rechaza un schema.sql con sentencias que no se pueden repetir', async () => {
  await assert.rejects(migrate(testDb(), 'CREATE TABLE IF NOT EXISTS a (x); DROP TABLE a;'), /CREATE … IF NOT EXISTS/);
});

test('una migración se aplica una sola vez y queda apuntada', async () => {
  const db = testDb();
  const add = [{ id: '2027-01-ejemplo', statements: ["ALTER TABLE settings ADD COLUMN nota TEXT DEFAULT ''"] }];
  await migrate(db, schemaSql(), add);
  await migrate(db, schemaSql(), add);
  const columns = db.sqlite.prepare('PRAGMA table_info(settings)').all().map(row => row.name);
  assert.equal(columns.filter(name => name === 'nota').length, 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM migrations').first('n'), 1);
});

test('si una migración falla, no queda a medias ni apuntada', async () => {
  const db = testDb();
  const broken = [{ id: 'rota', statements: ["ALTER TABLE settings ADD COLUMN nota TEXT DEFAULT ''", 'ALTER TABLE no_existe ADD COLUMN x TEXT'] }];
  await assert.rejects(migrate(db, schemaSql(), broken));
  const columns = db.sqlite.prepare('PRAGMA table_info(settings)').all().map(row => row.name);
  assert.ok(!columns.includes('nota'));
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM migrations').first('n'), 0);
});

test('si otra instancia ya la aplicó, no falla', async () => {
  const db = testDb();
  const add = [{ id: 'm1', statements: ["ALTER TABLE settings ADD COLUMN nota TEXT DEFAULT ''"] }];
  await migrate(db, schemaSql(), add);
  // Simula que esta instancia leyó la lista antes de que la otra terminara.
  let reads = 0;
  const flaky = {
    batch: db.batch.bind(db),
    prepare: (sql: string) => db.prepare(sql.startsWith('SELECT id FROM migrations') && reads++ === 0 ? 'SELECT id FROM migrations WHERE 0' : sql),
  } as unknown as D1Database;
  await migrate(flaky, schemaSql(), add);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM migrations').first('n'), 1);
});
