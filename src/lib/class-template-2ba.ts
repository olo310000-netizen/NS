/**
 * Primera plantilla de clase (2BA, 2.º de Bachillerato A). La guarda una sola vez la migración
 * «2026-12-plantilla-2ba»: NO CAMBIES ESTE ARCHIVO (una migración publicada no se cambia). Los
 * cambios de la plantilla se hacen en /admin → Plantillas, que sube su versión.
 */

type Special = '' | 'subida' | 'lectura' | 'no_cuenta';

const test = (id: string, name: string, criteria: string[], extra: { category?: string; special?: Special; averageWith?: string; term?: number } = {}) => ({
  id,
  name,
  term: extra.term ?? 1,
  category: extra.category ?? '',
  criteria,
  special: extra.special ?? '',
  averageWith: extra.averageWith ?? '',
});

const base = {
  countsForMean: true,
  mode: 'trimestres',
  termWeights: [1, 1, 1],
  retakePolicy: 'la_mas_alta',
  termTarget: null,
  courseTarget: null,
  template: null,
};

const general = [{ id: 'general', name: 'General', percent: 100 }];

const byCriteria = (tests: ReturnType<typeof test>[]) => ({ ...base, name: '', course: 2, method: 'criterios', categories: general, tests });

const byCategories = (categories: { id: string; name: string; percent: number }[], tests: ReturnType<typeof test>[], name = '') => ({
  ...base,
  name,
  course: 2,
  method: 'categorias',
  categories,
  tests,
});

export const TEMPLATE_2BA = {
  name: '2.º Bach A',
  note: 'Nota final del curso: media de los tres trimestres (a revisar).',
  subjects: [
    {
      subject: 'lengua',
      config: byCriteria([
        test('comentario-1', '1.ª prueba (comentario gimnasio)', ['4.1', '4.2', '5.1', '5.2', '7.1', '7.2', '8.1', '9.1', '9.2', '9.3', '10.1']),
        test('exposicion-oral', 'Exposición oral', ['3.1', '3.2', '6.1', '6.2', '8.1', '8.2']),
      ]),
    },
    {
      subject: 'filosofia',
      config: byCriteria([
        test('examen-1', 'Examen 1', ['2.2', '3.1', '5.1', '6.1']),
        test('examen-2', 'Examen 2', ['1.1', '2.1', '3.1', '3.2']),
        test('disertacion-platon', 'Disertación Platón', ['2.1', '7.1']),
        test('control-platon', 'Platón control', ['3.1']),
        test('tareas', 'Tareas', ['2.2']),
        test('lectura', 'Lectura', [], { special: 'lectura' }),
      ]),
    },
    {
      subject: 'tecnologia',
      config: byCriteria([
        test('examen-1', 'Examen 1 (ensayo)', ['2.1', '3.1', '4.1', '5.1']),
        test('recuperacion-examen-1', 'Recuperación examen 1', ['2.1', '3.1', '4.1', '5.1'], { averageWith: 'examen-1' }),
        test('examen-2', 'Examen 2 (neumática)', ['4.3', '2.1', '3.1', '4.1', '5.1']),
        test('recuperacion-examen-2', 'Recuperación examen 2', ['4.3'], { averageWith: 'examen-2' }),
        test('examen-3', 'Examen 3 (hidráulica)', ['4.3']),
        test('recuperacion-hidraulica', 'Recuperación hidráulica', ['4.3'], { averageWith: 'examen-3' }),
        test('practica-ensayo', 'Práctica de ensayo', ['1.2']),
        test('trabajo', 'Trabajo', [], { special: 'no_cuenta' }),
      ]),
    },
    {
      subject: 'matematicas',
      config: byCriteria([
        test('examen-tema-1', 'Examen tema 1', ['Tema 1']),
        test('examen-tema-2', 'Examen tema 2', ['Tema 2']),
        test('examen-tema-3', 'Examen tema 3', ['Tema 3']),
        test('subida', 'Subida por tema', [], { special: 'subida', term: 0 }),
      ]),
    },
    {
      subject: 'ingles',
      config: byCategories(
        [
          { id: 'writing', name: 'Writing', percent: 30 },
          { id: 'reading', name: 'Reading', percent: 30 },
          { id: 'use-of-english', name: 'Use of English', percent: 30 },
          { id: 'clase', name: 'Clase', percent: 10 },
        ],
        [
          test('examen-1-writing', 'Examen 1 · Writing', [], { category: 'writing' }),
          test('examen-1-reading', 'Examen 1 · Reading', [], { category: 'reading' }),
          test('examen-1-use', 'Examen 1 · Use of English', [], { category: 'use-of-english' }),
          test('examen-2-writing', 'Examen 2 · Writing', [], { category: 'writing' }),
          test('examen-2-reading', 'Examen 2 · Reading', [], { category: 'reading' }),
          test('examen-2-use', 'Examen 2 · Use of English', [], { category: 'use-of-english' }),
          test('listening', 'Listening', [], { category: 'clase' }),
          test('control-verbos', 'Control de verbos', [], { category: 'clase' }),
          test('control-vocabulario', 'Control de vocabulario', [], { category: 'clase' }),
          test('trabajo-clase', 'Trabajo en clase', [], { category: 'clase' }),
        ],
      ),
    },
    {
      subject: 'fisica',
      config: byCategories(
        [
          { id: 'parcial-1', name: 'Parcial 1', percent: 10 },
          { id: 'parcial-2', name: 'Parcial 2', percent: 10 },
          { id: 'parcial-3', name: 'Parcial 3', percent: 10 },
          { id: 'tareas', name: 'Tareas', percent: 10 },
          { id: 'trimestral', name: 'Trimestral', percent: 60 },
        ],
        [
          test('parcial-1', 'Parcial 1', [], { category: 'parcial-1' }),
          test('parcial-2', 'Parcial 2', [], { category: 'parcial-2' }),
          test('parcial-3', 'Parcial 3', [], { category: 'parcial-3' }),
          test('tareas', 'Tareas', [], { category: 'tareas' }),
          test('trimestral', 'Trimestral', [], { category: 'trimestral' }),
        ],
      ),
    },
    {
      subject: 'historia',
      config: byCategories(
        [
          { id: 'examenes', name: 'Exámenes', percent: 90 },
          { id: 'tareas', name: 'Tareas', percent: 10 },
        ],
        [
          test('examen-1', 'Examen 1', [], { category: 'examenes' }),
          test('examen-2', 'Examen 2', [], { category: 'examenes' }),
          test('examen-3', 'Examen 3', [], { category: 'examenes' }),
          test('tareas', 'Tareas', [], { category: 'tareas' }),
        ],
      ),
    },
    {
      subject: '',
      config: byCategories(
        [
          { id: 'entrega-1', name: 'Entrega 1', percent: 70 },
          { id: 'entrega-2', name: 'Entrega 2', percent: 30 },
        ],
        [test('entrega-1', 'Entrega 1', [], { category: 'entrega-1' }), test('entrega-2', 'Entrega 2', [], { category: 'entrega-2' })],
        'Laboratorio de Química',
      ),
    },
    {
      subject: '',
      config: byCategories(general, [], 'Educación Física'),
    },
  ],
};
