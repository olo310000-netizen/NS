import test from 'node:test';
import assert from 'node:assert/strict';
import { SECRETS, missingSecrets, missingText, secretsStatus } from './secrets.ts';

test('dice qué secretos faltan, sin valores', () => {
  const env = { GOOGLE_CLIENT_ID: 'id-de-prueba', GOOGLE_CLIENT_SECRET: '  ', CALENDAR_KEY: 42 };
  assert.deepEqual(missingSecrets(env, ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'CALENDAR_KEY']), ['GOOGLE_CLIENT_SECRET', 'CALENDAR_KEY']);
  assert.equal(missingText([]), '');
  assert.equal(missingText(['CALENDAR_KEY']), 'Falta el secreto CALENDAR_KEY.');
  assert.equal(missingText(['A', 'B', 'C']), 'Faltan los secretos A, B y C.');
  const status = secretsStatus(env);
  assert.equal(status.length, SECRETS.length);
  assert.deepEqual(status.find(s => s.name === 'GOOGLE_CLIENT_ID'), { name: 'GOOGLE_CLIENT_ID', purpose: 'Entrar con Google', set: true, optional: false });
  assert.ok(!JSON.stringify(status).includes('id-de-prueba'));
});
