import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ALERTS, buildAlerts, schoolYearStart, termForDate } from './grades-alerts.ts';
import type { AgendaEntry, GradeAlert } from './grades-alerts.ts';
import { summarizeGrades } from './grades-model.ts';
import { defaultSubjectConfig } from './grades-schema.ts';
import type { GradeItem, GradesData, SubjectConfig } from './grades-schema.ts';

// Domingo 13 de diciembre de 2026: 1.er trimestre.
const TODAY = '2026-12-13';
const ALLOWED = ['matematicas', 'fisica', 'quimica', 'ingles', 'historia'];

let counter = 0;
function note(subject: string, term: number, mark: number, extra: Partial<GradeItem> = {}): GradeItem {
  counter += 1;
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`,
    subject,
    kind: 'nota',
    term,
    category: 'general',
    title: 'Examen',
    date: '2026-10-01',
    mark,
    weight: 1,
    test: '',
    criteria: [],
    entryId: '',
    ...extra,
  } as GradeItem;
}

function exam(id: string, subject: string, date: string, kind = 'exam'): AgendaEntry {
  return { id, title: 'Examen ' + subject, subject, date, kind };
}

function alertsFor(
  items: GradeItem[],
  agenda: AgendaEntry[] = [],
  configs: Record<string, SubjectConfig> = {},
  dismissed: string[] = [],
): GradeAlert[] {
  const data: GradesData = { items, configs, firstYear: { mean: null, subjects: null }, dismissed };
  return buildAlerts({ subjects: summarizeGrades(data, ALLOWED).subjects, agenda, today: TODAY, dismissed });
}

const withTargets = (termTarget: number | null, courseTarget: number | null): SubjectConfig => ({
  ...defaultSubjectConfig(),
  termTarget,
  courseTarget,
});

const seventyThirty = (courseTarget: number | null): SubjectConfig => ({
  ...defaultSubjectConfig(),
  categories: [
    { id: 'ex', name: 'Exámenes', percent: 70 },
    { id: 'tr', name: 'Trabajos', percent: 30 },
  ],
  courseTarget,
});

describe('termForDate', () => {
  test('septiembre a diciembre es el 1.er trimestre', () => {
    assert.equal(termForDate('2026-09-15'), 1);
    assert.equal(termForDate('2026-12-31'), 1);
  });
  test('enero a marzo es el 2.º trimestre', () => {
    assert.equal(termForDate('2027-01-08'), 2);
    assert.equal(termForDate('2027-03-31'), 2);
  });
  test('abril a agosto es el 3.er trimestre', () => {
    assert.equal(termForDate('2027-04-01'), 3);
    assert.equal(termForDate('2027-06-10'), 3);
    assert.equal(termForDate('2026-08-01'), 3);
  });
});

test('schoolYearStart da el 1 de septiembre del curso', () => {
  assert.equal(schoolYearStart('2026-12-13'), '2026-09-01');
  assert.equal(schoolYearStart('2027-02-01'), '2026-09-01');
  assert.equal(schoolYearStart('2026-08-31'), '2025-09-01');
});

describe('aviso: por debajo de 5', () => {
  test('dice la nota y la que necesita en el próximo examen para llegar al 5', () => {
    // (4 + 4,6 + x) / 3 = 5 → x = 6,4
    const [alert, ...rest] = alertsFor([note('quimica', 1, 4), note('quimica', 1, 4.6)]);
    assert.equal(rest.length, 0);
    assert.equal(alert.kind, 'suspenso');
    assert.equal(alert.key, 'suspenso:quimica:1');
    assert.equal(alert.subject, 'quimica');
    assert.equal(alert.text, 'Vas por debajo de 5 en Química: llevas un 4,30.');
    assert.equal(alert.detail, 'Necesitas un 6,40 en el próximo examen para llegar al 5.');
  });

  test('si ni con un 10 llega, lo dice', () => {
    const [alert] = alertsFor([note('quimica', 1, 0), note('quimica', 1, 0)]);
    assert.equal(alert.detail, 'Ni con un 10 en el próximo examen llegas al 5.');
  });

  test('si también está por debajo del objetivo, sale un solo aviso', () => {
    const alerts = alertsFor([note('quimica', 1, 4)], [], { quimica: withTargets(null, 8) });
    assert.deepEqual(alerts.map(alert => alert.kind), ['suspenso']);
  });
});

describe('aviso: por debajo del objetivo', () => {
  test('objetivo del curso, con la nota necesaria en el próximo examen', () => {
    // (7 + x) / 2 = 8 → x = 9
    const [alert] = alertsFor([note('fisica', 1, 7)], [], { fisica: withTargets(null, 8) });
    assert.equal(alert.kind, 'objetivo');
    assert.equal(alert.key, 'objetivo:fisica:1');
    assert.equal(alert.text, 'Vas por debajo de tu objetivo en Física: llevas un 7,00 y tu objetivo es 8,00.');
    assert.equal(alert.detail, 'Necesitas un 9,00 en el próximo examen para llegar a tu objetivo.');
  });

  test('usa la categoría con más porcentaje y la nombra', () => {
    // Exámenes 6 y Trabajos 8 → 6,6. Con x en Exámenes: 0,7·(6 + x)/2 + 2,4 = 7 → x = 7,1428… → 7,15
    const items = [note('fisica', 1, 6, { category: 'ex' }), note('fisica', 1, 8, { category: 'tr' })];
    const [alert] = alertsFor(items, [], { fisica: seventyThirty(7) });
    assert.equal(alert.detail, 'Necesitas un 7,15 en la próxima nota de Exámenes para llegar a tu objetivo.');
  });

  test('si no hay objetivo del curso, mira el del trimestre actual', () => {
    // (6 + x) / 2 = 7 → x = 8
    const [alert] = alertsFor([note('ingles', 1, 6)], [], { ingles: withTargets(7, null) });
    assert.equal(alert.text, 'Vas por debajo de tu objetivo del 1.er trimestre en Inglés: llevas un 6,00 y tu objetivo es 7,00.');
    assert.equal(alert.detail, 'Necesitas un 8,00 en el próximo examen para llegar a tu objetivo.');
  });

  test('no hay aviso si llega al objetivo, si no tiene objetivo o si no tiene notas', () => {
    const alerts = alertsFor(
      [note('fisica', 1, 8), note('matematicas', 1, 6)],
      [],
      { fisica: withTargets(null, 8), historia: withTargets(null, 9) },
    );
    assert.deepEqual(alerts, []);
  });
});

describe('aviso: examen en la Agenda en los próximos 14 días', () => {
  const below5 = [note('quimica', 1, 4)];

  test('de una asignatura por debajo de 5, con la nota que necesita en ese examen', () => {
    // (4 + x) / 2 = 5 → x = 6
    const alerts = alertsFor(below5, [exam('e1', 'quimica', '2026-12-17')]);
    assert.equal(alerts.length, 1, 'sustituye al aviso de "por debajo de 5"');
    const [alert] = alerts;
    assert.equal(alert.kind, 'examen_cerca');
    assert.equal(alert.key, 'examen:e1');
    assert.equal(alert.text, 'Tienes examen de Química el jueves y vas por debajo de 5.');
    assert.equal(alert.detail, 'Necesitas un 6,00 en ese examen para llegar al 5.');
    assert.equal(alert.exam?.id, 'e1');
  });

  test('de una asignatura por debajo de su objetivo', () => {
    const [alert] = alertsFor([note('fisica', 1, 7)], [exam('e2', 'fisica', '2026-12-24')], { fisica: withTargets(null, 8) });
    assert.equal(alert.text, 'Tienes examen de Física el jueves 24 y vas por debajo de tu objetivo.');
    assert.equal(alert.detail, 'Necesitas un 9,00 en ese examen para llegar a tu objetivo.');
  });

  test('dice "hoy" y "mañana"', () => {
    assert.match(alertsFor(below5, [exam('e', 'quimica', '2026-12-13')])[0].text, /examen de Química hoy y/);
    assert.match(alertsFor(below5, [exam('e', 'quimica', '2026-12-14')])[0].text, /examen de Química mañana y/);
  });

  test('cuenta hasta 14 días, no más', () => {
    assert.equal(alertsFor(below5, [exam('e', 'quimica', '2026-12-27')])[0].kind, 'examen_cerca');
    assert.equal(alertsFor(below5, [exam('e', 'quimica', '2026-12-28')])[0].kind, 'suspenso');
  });

  test('solo exámenes, y solo de asignaturas que van mal', () => {
    const alerts = alertsFor(
      [note('quimica', 1, 4), note('matematicas', 1, 8)],
      [exam('a', 'quimica', '2026-12-15', 'study'), exam('b', 'matematicas', '2026-12-15')],
    );
    assert.deepEqual(alerts.map(alert => alert.kind), ['suspenso']);
  });

  test('con dos exámenes de la misma asignatura, avisa del más cercano', () => {
    const alerts = alertsFor(below5, [exam('tarde', 'quimica', '2026-12-22'), exam('pronto', 'quimica', '2026-12-15')]);
    assert.deepEqual(alerts.map(alert => alert.key), ['examen:pronto']);
  });
});

describe('aviso: examen pasado sin nota', () => {
  test('pregunta qué sacó y trae el examen para rellenar el formulario', () => {
    const [alert] = alertsFor([], [exam('p1', 'fisica', '2026-12-12')]);
    assert.equal(alert.kind, 'sin_nota');
    assert.equal(alert.key, 'sin-nota:p1');
    assert.equal(alert.text, '¿Qué sacaste en el examen de Física del 12?');
    assert.equal(alert.exam?.id, 'p1');
    assert.equal(alert.term, 1);
  });

  test('si es de otro mes, dice también el mes', () => {
    assert.equal(alertsFor([], [exam('p', 'fisica', '2026-11-20')])[0].text, '¿Qué sacaste en el examen de Física del 20 de noviembre?');
  });

  test('no avisa si ya tiene nota enlazada, si es de hoy, de otro curso o de una asignatura que no está en Notas', () => {
    const alerts = alertsFor(
      [note('fisica', 1, 7, { entryId: 'con-nota' })],
      [
        exam('con-nota', 'fisica', '2026-12-01'),
        exam('hoy', 'fisica', TODAY),
        exam('curso-pasado', 'fisica', '2026-06-10'),
        exam('general', 'general', '2026-12-01'),
        exam('no-elegida', 'biologia', '2026-12-01'),
      ],
    );
    assert.deepEqual(alerts, []);
  });
});

describe('orden, límite y descartes', () => {
  const items = [
    note('quimica', 1, 4), // por debajo de 5, con examen el jueves
    note('historia', 1, 3), // por debajo de 5
    note('matematicas', 1, 4.5), // por debajo de 5
    note('fisica', 1, 7), // por debajo de su objetivo
  ];
  const agenda = [
    exam('jueves', 'quimica', '2026-12-17'),
    exam('pasado-1', 'ingles', '2026-12-01'),
    exam('pasado-2', 'ingles', '2026-12-10'),
  ];
  const configs = { fisica: withTargets(null, 8) };

  test('primero exámenes cercanos, luego por debajo de 5, luego sin nota y luego objetivos', () => {
    const all = alertsFor(items, agenda, configs).map(alert => alert.key);
    assert.deepEqual(all, ['examen:jueves', 'suspenso:historia:1', 'suspenso:matematicas:1', 'sin-nota:pasado-2', 'sin-nota:pasado-1']);
    assert.equal(all.length, MAX_ALERTS);
  });

  test('los descartados no salen y dejan sitio a los siguientes', () => {
    const keys = alertsFor(items, agenda, configs, ['suspenso:historia:1']).map(alert => alert.key);
    assert.deepEqual(keys, ['examen:jueves', 'suspenso:matematicas:1', 'sin-nota:pasado-2', 'sin-nota:pasado-1', 'objetivo:fisica:1']);
  });

  test('descartar el aviso del examen no hace salir el de "por debajo de 5" de esa asignatura', () => {
    const keys = alertsFor([note('quimica', 1, 4)], [exam('jueves', 'quimica', '2026-12-17')], {}, ['examen:jueves']).map(alert => alert.key);
    assert.deepEqual(keys, []);
  });
});
