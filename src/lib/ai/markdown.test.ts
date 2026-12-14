import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInline, parseMarkdown } from './markdown.ts';

const text = (value: string) => ({ type: 'text', text: value });
const p = (...children: unknown[]) => ({ type: 'paragraph', children });

test('párrafos separados por líneas en blanco; los saltos de línea se respetan', () => {
  assert.deepEqual(parseMarkdown('Hola\nqué tal\n\nAdiós'), [p(text('Hola'), { type: 'br' }, text('qué tal')), p(text('Adiós'))]);
});

test('negrita, cursiva y código', () => {
  assert.deepEqual(parseInline('Un **paso _clave_** y `x = 2`'), [
    text('Un '),
    { type: 'strong', children: [text('paso '), { type: 'em', children: [text('clave')] }] },
    text(' y '),
    { type: 'code', text: 'x = 2' },
  ]);
  assert.deepEqual(parseInline('*a*'), [{ type: 'em', children: [text('a')] }]);
});

test('fórmulas en línea y aparte, con $ y con \\( \\[', () => {
  assert.deepEqual(parseInline('Si $x^2 = 4$, entonces \\(x = \\pm 2\\)'), [
    text('Si '),
    { type: 'math', tex: 'x^2 = 4', display: false },
    text(', entonces '),
    { type: 'math', tex: 'x = \\pm 2', display: false },
  ]);
  assert.deepEqual(parseMarkdown('Queda:\n\n$$\nf\'(x) = 2x\n$$\n\nFin'), [p(text('Queda:')), { type: 'math', tex: "f'(x) = 2x" }, p(text('Fin'))]);
  assert.deepEqual(parseMarkdown('\\[ a_n = \\frac{1}{n} \\]'), [{ type: 'math', tex: 'a_n = \\frac{1}{n}' }]);
  assert.deepEqual(parseMarkdown('$$a$$ y $$b$$'), [p({ type: 'math', tex: 'a', display: true }, text(' y '), { type: 'math', tex: 'b', display: true })]);
});

test('los guiones bajos y asteriscos de una fórmula no son cursiva', () => {
  assert.deepEqual(parseInline('$a_1 * b_2$ y _sí_'), [{ type: 'math', tex: 'a_1 * b_2', display: false }, text(' y '), { type: 'em', children: [text('sí')] }]);
});

test('el símbolo del euro o del dólar suelto no abre una fórmula', () => {
  assert.deepEqual(parseInline('Cuesta 5$ y 3 $ más'), [text('Cuesta 5$ y 3 $ más')]);
  assert.deepEqual(parseInline('De 5$ a 10$'), [text('De 5$ a 10$')]);
  assert.deepEqual(parseInline('Escapado: \\$x\\$'), [text('Escapado: $x$')]);
});

test('marcas sin cerrar (la respuesta aún está llegando) se quedan como texto', () => {
  assert.deepEqual(parseInline('Un **paso'), [text('Un **paso')]);
  assert.deepEqual(parseInline('Sea $x^'), [text('Sea $x^')]);
  assert.deepEqual(parseMarkdown('Mira:\n\n$$\nx = '), [p(text('Mira:')), { type: 'math', tex: 'x =', open: true }]);
});

test('títulos y separadores', () => {
  assert.deepEqual(parseMarkdown('## Paso 1\n---\nTexto'), [{ type: 'heading', level: 2, children: [text('Paso 1')] }, { type: 'hr' }, p(text('Texto'))]);
});

test('listas numeradas y con viñetas, anidadas por sangría', () => {
  const blocks = parseMarkdown('1. Datos:\n   - $a = 2$\n   - $b = 3$\n2. **Calcula**\n\n3. Comprueba');
  assert.deepEqual(blocks, [
    {
      type: 'list',
      ordered: true,
      start: 1,
      items: [
        [
          p(text('Datos:')),
          {
            type: 'list',
            ordered: false,
            items: [[p({ type: 'math', tex: 'a = 2', display: false })], [p({ type: 'math', tex: 'b = 3', display: false })]],
          },
        ],
        [p({ type: 'strong', children: [text('Calcula')] })],
        [p(text('Comprueba'))],
      ],
    },
  ]);
});

test('una lista que empieza en otro número lo conserva', () => {
  const [list] = parseMarkdown('3. Tercero\n4. Cuarto');
  assert.equal(list.type === 'list' && list.start, 3);
});

test('fórmula aparte dentro de un punto de la lista', () => {
  assert.deepEqual(parseMarkdown('- Deriva:\n\n  $$f\'(x) = 1$$\n- Fin'), [
    {
      type: 'list',
      ordered: false,
      items: [[p(text('Deriva:')), { type: 'math', tex: "f'(x) = 1" }], [p(text('Fin'))]],
    },
  ]);
});

test('tablas sencillas', () => {
  assert.deepEqual(parseMarkdown('| x | f(x) |\n|---|:---:|\n| 0 | $1$ |\n| 1 | 2 |'), [
    {
      type: 'table',
      head: [[text('x')], [text('f(x)')]],
      rows: [
        [[text('0')], [{ type: 'math', tex: '1', display: false }]],
        [[text('1')], [text('2')]],
      ],
    },
  ]);
});

test('código y citas', () => {
  assert.deepEqual(parseMarkdown('```\nprint(1)\n**no**\n```\n> Ojo: *esto*'), [
    { type: 'code', text: 'print(1)\n**no**' },
    { type: 'quote', children: [p(text('Ojo: '), { type: 'em', children: [text('esto')] })] },
  ]);
});

test('no hay HTML: las etiquetas se quedan como texto', () => {
  assert.deepEqual(parseMarkdown('<img src=x onerror=alert(1)>'), [p(text('<img src=x onerror=alert(1)>'))]);
});
