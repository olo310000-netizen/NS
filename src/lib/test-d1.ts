/**
 * Solo para tests: una base D1 en memoria hecha con node:sqlite, con lo que usa la app
 * (prepare, bind, first, all, run, batch). batch es una transacción, como en D1.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

type Value = string | number | null;

class Statement {
  private readonly sqlite: DatabaseSync;
  readonly sql: string;
  private readonly values: Value[];
  constructor(sqlite: DatabaseSync, sql: string, values: Value[] = []) {
    this.sqlite = sqlite;
    this.sql = sql;
    this.values = values;
  }
  bind(...values: Value[]) {
    for (const value of values) {
      if (value !== null && typeof value !== 'string' && typeof value !== 'number') throw new TypeError('D1 de prueba: valor no admitido ' + typeof value);
    }
    return new Statement(this.sqlite, this.sql, values);
  }
  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.sqlite.prepare(this.sql).get(...this.values) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (column ? (row[column] as T) : (row as T)) ?? null;
  }
  async all<T = Record<string, unknown>>() {
    return { success: true, results: this.rows() as T[], meta: {} };
  }
  async run() {
    const result = this.sqlite.prepare(this.sql).run(...this.values);
    return { success: true, results: [], meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
  rows() {
    const statement = this.sqlite.prepare(this.sql);
    // Las sentencias que no devuelven filas (CREATE, INSERT sin RETURNING…) se ejecutan con run.
    if (!statement.columns().length) {
      const result = statement.run(...this.values);
      return Object.assign([], { changes: Number(result.changes) });
    }
    return statement.all(...this.values);
  }
}

export class TestD1 {
  readonly sqlite = new DatabaseSync(':memory:');
  prepare(sql: string) {
    return new Statement(this.sqlite, sql);
  }
  async batch(statements: Statement[]) {
    this.sqlite.exec('BEGIN');
    try {
      const results = statements.map(statement => {
        const rows = statement.rows() as unknown[] & { changes?: number };
        return { success: true, results: rows, meta: { changes: rows.changes ?? 0 } };
      });
      this.sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  async exec(sql: string) {
    this.sqlite.exec(sql);
    return { count: 1, duration: 0 };
  }
}

/** Base de prueba como D1Database, para pasarla a las funciones de la app. */
export function testDb(): D1Database & TestD1 {
  return new TestD1() as unknown as D1Database & TestD1;
}

export const schemaSql = () => readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8');
