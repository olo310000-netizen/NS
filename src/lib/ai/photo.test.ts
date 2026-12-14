import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanDescription, fitSize, isJpegDataUrl, splitPhoto, withPhoto } from './photo.ts';

// JPEG de 1×1 px de verdad (empieza por FF D8 FF).
const JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=';

test('la foto se reduce para que el lado largo no pase del máximo, sin deformarla', () => {
  assert.deepEqual(fitSize(4032, 3024, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(fitSize(3024, 4032, 1600), { width: 1200, height: 1600 });
  assert.deepEqual(fitSize(800, 600, 1600), { width: 800, height: 600 }, 'las pequeñas no se agrandan');
  assert.deepEqual(fitSize(5000, 3, 1600), { width: 1600, height: 1 }, 'nunca 0 px');
});

test('solo se aceptan fotos JPEG en data URL de verdad', () => {
  assert.equal(isJpegDataUrl(JPEG), true);
  assert.equal(isJpegDataUrl(JPEG.replace('image/jpeg', 'image/png')), false);
  // Dice ser JPEG, pero es un PNG.
  assert.equal(isJpegDataUrl('data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'), false);
  assert.equal(isJpegDataUrl('data:image/jpeg;base64,/9j/4AAQ<script>'), false);
  assert.equal(isJpegDataUrl('data:image/jpeg;base64,'), false);
  assert.equal(isJpegDataUrl('https://example.com/foto.jpg'), false);
});

test('la descripción que guarda el historial: una línea corta y limpia', () => {
  assert.equal(cleanDescription('  **Ejercicio** de derivadas\n de una función racional.  '), 'Ejercicio de derivadas de una función racional', 'sin punto final: es una etiqueta');
  assert.equal(cleanDescription('Texto [con] corchetes'), 'Texto con corchetes');
  assert.equal(cleanDescription('   '), null);
  assert.ok(cleanDescription('palabra '.repeat(100))!.length <= 160);
});

test('en el historial, la foto queda como una nota con su descripción', () => {
  const saved = withPhoto('¿Cómo empiezo el apartado b?', 'Ejercicio de límites');
  assert.equal(saved, '[Foto: Ejercicio de límites]\n\n¿Cómo empiezo el apartado b?');
  assert.deepEqual(splitPhoto(saved), { photo: 'Ejercicio de límites', text: '¿Cómo empiezo el apartado b?' });
  // Sin texto o sin descripción (si la IA no pudo describirla).
  assert.deepEqual(splitPhoto(withPhoto('', 'Apuntes de la célula')), { photo: 'Apuntes de la célula', text: '' });
  assert.deepEqual(splitPhoto(withPhoto('Hola', null)), { photo: '', text: 'Hola' });
  // Un mensaje normal no tiene foto.
  assert.deepEqual(splitPhoto('¿Qué es un ion?'), { photo: null, text: '¿Qué es un ion?' });
});
