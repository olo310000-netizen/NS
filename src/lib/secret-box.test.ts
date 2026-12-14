import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBox, randomToken, sealBox } from './secret-box.ts';

const KEY = Buffer.alloc(32, 7).toString('base64');
const OTHER = Buffer.alloc(32, 9).toString('base64');
const URL_ = 'https://calendar.google.com/calendar/ical/ana%40gmail.com/private-abc123/basic.ics';

test('cifra y descifra con la misma clave y el mismo alumno', async () => {
  const box = await sealBox(URL_, KEY, 'ana');
  assert.ok(box.startsWith('v1.'));
  assert.ok(!box.includes('calendar.google.com'));
  assert.equal(await openBox(box, KEY, 'ana'), URL_);
});

test('cada vez sale distinto (IV aleatorio)', async () => {
  assert.notEqual(await sealBox(URL_, KEY, 'ana'), await sealBox(URL_, KEY, 'ana'));
});

test('no se abre con otra clave ni con otro alumno', async () => {
  const box = await sealBox(URL_, KEY, 'ana');
  await assert.rejects(openBox(box, OTHER, 'ana'));
  await assert.rejects(openBox(box, KEY, 'luis'));
});

test('una clave que no es de 32 bytes da un error claro', async () => {
  await assert.rejects(sealBox(URL_, 'corta', 'ana'), /32 bytes/);
});

test('randomToken: largo, aleatorio y apto para una URL', () => {
  const a = randomToken();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, randomToken());
});
