/**
 * npm run report:pau
 * Escribe docs/PAU-DATOS.md a partir de web/pau-data (y de los archivos de web/).
 * Las tablas y listas salen de los datos; vuelve a ejecutarlo cuando cambien.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pauIndexSchema, pauSubjectDataSchema, type PauExercise, type PauSubjectData } from '../src/lib/pau-model.ts';
import { subjects as names } from '../src/lib/subjects.ts';
import { PAU_DATA_DIR, ROOT } from './build-pau-data.ts';
import { localPath } from './pau-check.ts';
import { PAU_SOURCES } from './pau-sources.ts';
import { countsAsExam, FREQUENCY_RULES, pauFrequency, topicShare, TOPICS_UNDER_REVIEW } from '../src/lib/pau-frequency.ts';

/** Años que se esperan en la Biblioteca. */
const FIRST_YEAR = 2019;
const LAST_YEAR = 2026;
/** Lista para simulacros: da para tantos simulacros distintos y ningún tema se lleva más de esta parte. */
const READY = { mocks: 5, maxShare: 0.6 };
/** Parcial: al menos estos ejercicios útiles. */
const PARTIAL = 20;

const dir = join(ROOT, PAU_DATA_DIR);
const index = pauIndexSchema.parse(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')));
const all: PauSubjectData[] = index.subjects.map(summary =>
  pauSubjectDataSchema.parse(JSON.parse(readFileSync(join(dir, `${summary.subject}.json`), 'utf8'))),
);
const exercises = all.flatMap(d => d.exercises);
const exams = all.flatMap(d => d.exams);

// ——— Utilidades ———
const name = (subject: string) => names[subject] ?? subject;
const count = <T>(list: T[], test: (item: T) => unknown) => list.filter(test).length;
const fmt = (n: number) => n.toLocaleString('es-ES');
const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)} %` : '—');
const and = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list.at(-1)}`);
/** Las columnas de números (o «—», o un número con una nota) van a la derecha; el texto, a la izquierda. */
function table(head: string[], rows: (string | number)[][]) {
  const numeric = head.map((_, i) => rows.every(row => typeof row[i] === 'number' || /^(—|\d+ \()/.test(String(row[i]))));
  return [
    `| ${head.join(' | ')} |`,
    `|${numeric.map(right => (right ? ' ---: ' : ' --- ')).join('|')}|`,
    ...rows.map(row => `| ${row.map(cell => (typeof cell === 'number' ? fmt(cell) : cell)).join(' | ')} |`),
  ].join('\n');
}
/** 2019, 2020, 2021, 2023 → «2019–2021 y 2023». */
function ranges(years: number[]) {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j > i ? `${sorted[i]}–${sorted[j]}` : `${sorted[i]}`);
    i = j + 1;
  }
  return and(parts);
}
function topicCounts(list: PauExercise[]) {
  const counts = new Map<string, number>();
  for (const e of list) for (const topic of e.topics) counts.set(topic, (counts.get(topic) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
}
const subjectsWith = (test: (e: PauExercise) => unknown) => all.filter(d => d.exercises.some(test)).map(d => name(d.subject));

const hasText = (e: PauExercise) => !!e.statement;
const solved = (e: PauExercise) => !!e.solution && e.solution.text.trim() !== '';
const solvedImage = (e: PauExercise) => !!e.solution?.images?.length || !!e.solution?.pdf;
const visible = (e: PauExercise) => e.images.length > 0 || !!e.pdf || e.statement?.origin === 'literal';
/** Útil para un simulacro: ejercicio suelto, con tema, con el enunciado a la vista y con solución. */
const usable = (e: PauExercise) => e.cut === 'ejercicio' && e.topics.length > 0 && visible(e) && solved(e);

const lines: string[] = [];
const out = (...text: string[]) => lines.push(...text);

// ——— Resumen ———
out(
  '# Datos de la PAU',
  '',
  'Informe generado con `npm run report:pau` a partir de `web/pau-data/` (el modelo está en `src/lib/pau-model.ts`). No lo edites a mano: cambia los datos o `scripts/report-pau.ts` y vuelve a generarlo.',
  '',
  '## Resumen',
  '',
  `- **${all.length} asignaturas, ${fmt(exams.length)} exámenes y ${fmt(exercises.length)} entradas** (ejercicios, bloques o páginas).`,
  `- Recorte: ${fmt(count(exercises, e => e.cut === 'ejercicio'))} ejercicios sueltos, ${fmt(count(exercises, e => e.cut === 'bloque'))} bloques y ${fmt(count(exercises, e => e.cut === 'pagina'))} páginas enteras.`,
  `- Enunciado en texto: ${fmt(count(exercises, hasText))} (${pct(count(exercises, hasText), exercises.length)}). De ellos, ${fmt(count(exercises, e => e.statement?.origin === 'automatica'))} son texto sacado del PDF sin revisar, ${fmt(count(exercises, e => e.statement?.origin === 'resumen'))} resúmenes y ${fmt(count(exercises, e => e.statement?.origin === 'literal'))} copias literales.`,
  `- Solución en texto: ${fmt(count(exercises, solved))} (${pct(count(exercises, solved), exercises.length)}). Solución en imagen o PDF: ${fmt(count(exercises, solvedImage))} (${and(subjectsWith(solvedImage))}). Recortes de los criterios oficiales: ${fmt(count(exercises, e => !!e.criteriaImages))}.`,
  `- Útiles para simulacros (ejercicio suelto, con tema, enunciado a la vista y solución en texto): ${fmt(count(exercises, usable))}.`,
  `- Puntuación de cada ejercicio: ${fmt(count(exercises, e => e.points !== undefined))}.`,
  '',
  'Los «recortes de criterios» son trozos de los criterios oficiales de corrección: unas veces traen el resultado y otras solo cómo se puntúa. La Biblioteca todavía no los muestra.',
  '',
);

// ——— Tabla por asignatura ———
out('## Por asignatura', '');
out(
  table(
    ['Asignatura', 'Exámenes', 'Años', 'Ordinaria', 'Extraordinaria', 'Sin indicar', 'Sueltos', 'Bloques', 'Páginas', 'Enunciado en texto', 'Solución en texto', 'Solución en imagen', 'Recortes de criterios'],
    all.map(d => {
      const ex = d.exercises;
      const auto = count(ex, e => e.statement?.origin === 'automatica');
      return [
        name(d.subject),
        d.exams.length,
        ranges(d.exams.map(e => e.year)),
        count(d.exams, e => e.call === 'ordinaria'),
        count(d.exams, e => e.call === 'extraordinaria'),
        count(d.exams, e => !e.call),
        count(ex, e => e.cut === 'ejercicio'),
        count(ex, e => e.cut === 'bloque'),
        count(ex, e => e.cut === 'pagina'),
        auto ? `${count(ex, hasText)} (${auto} sin revisar)` : count(ex, hasText),
        count(ex, solved),
        count(ex, solvedImage),
        count(ex, e => !!e.criteriaImages),
      ];
    }),
  ),
  '',
  '«Sin indicar»: el nombre publicado no dice si es ordinaria o extraordinaria (por ejemplo, «Titular A», «Reserva 2» o «Modelo oficial»). En Andalucía cada convocatoria tiene examen titular, suplente y de reserva. «Sin revisar»: texto sacado automáticamente del PDF.',
  '',
);

// ——— Temas ———
out('## Temas', '', 'Entre paréntesis, cuántas entradas tiene cada tema. Los marcados con * se pusieron buscando palabras del enunciado y conviene revisarlos.', '');
for (const d of all) {
  const auto = new Set(d.exercises.filter(e => e.topicsAuto).flatMap(e => e.topics));
  const list = topicCounts(d.exercises).map(([topic, n]) => `${topic}${auto.has(topic) ? '*' : ''} (${n})`);
  out(`- **${name(d.subject)}**: ${list.join(' · ')}`);
}
out(
  '',
  'Hay nombres que se solapan porque vienen de fuentes distintas (en Matemáticas II, «Integrales» e «Integrales y áreas», o «Geometría», «Geometría espacial» y «Geometría del espacio»), cajones genéricos («Problemas de examen», «Cuestiones de examen», «Cuestiones breves», «Láminas de examen») y errores (ver «Otros problemas»). Para los simulacros hace falta una lista fija de temas por asignatura, sacada del temario oficial, y pasar cada ejercicio a uno de ellos.',
  '',
);

// ——— Qué cae más ———
const WARNING_TEXT: Record<string, string> = {
  'pocos-examenes': `pocos exámenes (menos de ${FREQUENCY_RULES.minExams})`,
  'en-revision': 'temas con errores conocidos',
  'temas-automaticos': `temas puestos por palabras clave (${FREQUENCY_RULES.maxAutoShare * 100} % o más de las entradas)`,
  'sin-temas': `casi todo en temas genéricos (menos de ${FREQUENCY_RULES.minTopics} temas concretos)`,
  'partes-del-examen': `los «temas» son las partes fijas del examen (todos salen en el ${FREQUENCY_RULES.examPartShare * 100} % o más)`,
};
const frequencies = all.map(d => ({ d, f: d.frequency ?? pauFrequency(d.subject, d.exams, d.exercises) }));
out(
  '## Qué cae más',
  '',
  'La Biblioteca enseña, en cada asignatura, en cuántos exámenes ha salido cada tema y la última vez. Lo calcula `npm run build:pau` (`src/lib/pau-frequency.ts`) y se guarda en el campo `frequency` de cada asignatura, así que cambia solo cuando cambian los datos. Es un dato histórico: no quiere decir que un tema vaya a caer.',
  '',
  '- **Qué cuenta como examen**: cada examen que se puso en una convocatoria de la PAU de Andalucía: ordinaria y extraordinaria, con su examen titular, los suplentes, los de reserva, incidencias e incompatibilidad, y también los que el nombre publicado no lo dice («Titular A», «Reserva 2»…). En Inglés, el de la fase de acceso y el de admisión son dos exámenes. En Matemáticas II, Física y Tecnología muchos nombres empiezan por «Modelo oficial» aunque son exámenes de convocatoria: cuentan.',
  '- **Qué no cuenta**: los modelos (exámenes de muestra publicados para preparar la PAU: «Modelo», «Modelo 1»…), las entradas que son solo criterios de corrección («Criterios …» de Inglés) y los exámenes sin ningún ejercicio con tema en la Biblioteca.',
  '- **Cuándo ha salido un tema**: si al menos un ejercicio de ese examen tiene ese tema, aunque fuera en una de las opciones a elegir. Cuenta una vez por examen. **Porcentaje**: exámenes con el tema ÷ exámenes que cuentan de la asignatura. **Última vez**: año del último examen que cuenta con ese tema.',
  '- **Temas genéricos** («Cuestiones de …», «Problemas …», «Láminas de examen», «Desarrollo de temas» o el nombre de la asignatura): agrupan preguntas de varios temas. No se ordenan con los demás.',
  '- **Cuándo no se enseñan porcentajes** (en su lugar, la Biblioteca lo explica y lista los temas): ' + Object.values(WARNING_TEXT).join('; ') + '. Los números están en `FREQUENCY_RULES` y las asignaturas con errores conocidos en `TOPICS_UNDER_REVIEW`.',
  '',
);
out(
  table(
    ['Asignatura', 'Exámenes que cuentan', 'Años', 'No cuentan', 'Porcentajes', 'Temas que más salen'],
    frequencies.map(({ d, f }) => {
      const modelos = count(d.exams, e => e.variant === 'modelo');
      const criterios = count(d.exams, e => !countsAsExam(e)) - modelos;
      const sinTema = count(d.exams, e => countsAsExam(e)) - f.exams;
      const excluded = [modelos && `${modelos} modelos`, criterios && `${criterios} de criterios`, sinTema && `${sinTema} sin ejercicios con tema`].filter(Boolean);
      const top = f.topics.filter(t => !t.generic).slice(0, 3);
      return [
        name(d.subject),
        f.exams,
        f.years ? `${f.years[0]}–${f.years[1]}` : '—',
        excluded.join(', ') || '—',
        f.warning ? `No: ${WARNING_TEXT[f.warning]}` : 'Sí',
        f.warning ? '—' : top.map(t => `${t.topic} (${topicShare(t.exams, f.exams)} %, ${t.last})`).join(' · '),
      ];
    }),
  ),
  '',
  '### Para la limpieza de datos',
  '',
  'Lo que hace que una asignatura no tenga porcentajes o que sus porcentajes se queden cortos:',
  '',
);
for (const { d, f } of frequencies) {
  const notes: string[] = [];
  if (TOPICS_UNDER_REVIEW[d.subject]) notes.push(TOPICS_UNDER_REVIEW[d.subject]);
  const counted = d.exercises.filter(e => f.topics.length && e.topics.length && d.exams.some(x => x.id === e.examId && countsAsExam(x)));
  const auto = count(counted, e => e.topicsAuto);
  if (auto) notes.push(`${auto} de ${counted.length} entradas con temas puestos por palabras clave (${pct(auto, counted.length)}).`);
  const generic = f.topics.filter(t => t.generic);
  if (generic.length) notes.push(`Temas genéricos: ${and(generic.map(t => `«${t.topic}» (${t.exams} exámenes)`))}. Hay que repartir sus preguntas en temas del temario.`);
  if (f.warning === 'partes-del-examen') notes.push('Los temas son las partes del examen: hace falta clasificar por contenido (por ejemplo, tipo de texto o de redacción).');
  const old = f.years ? f.topics.filter(t => !t.generic && t.last < f.years![1] - 1) : [];
  if (old.length) notes.push(`No salen desde hace más de un año: ${and(old.map(t => `«${t.topic}» (${t.last})`))}. Puede ser un cambio de temario o el mismo tema con otro nombre.`);
  if (notes.length) out(`- **${name(d.subject)}**: ${notes.join(' ')}`);
}
out('');

// ——— Simulacros ———
out(
  '## Simulacros: qué asignaturas están listas',
  '',
  'Un ejercicio es **útil** para un simulacro si es un ejercicio suelto (no un bloque ni una página entera), tiene tema, su enunciado se ve (recorte, PDF o texto literal) y tiene solución en texto. **Simulacros posibles**: cuántos exámenes completos se pueden montar con los útiles sin repetir ejercicio (útiles ÷ ejercicios por examen); solo se calcula si los exámenes de la asignatura están separados del todo en ejercicios sueltos.',
  '',
  `**Lista**: da para ${READY.mocks} simulacros o más y ningún tema se lleva más del ${READY.maxShare * 100} % de los útiles. **Parcial**: al menos ${PARTIAL} útiles, pero no llega. **No**: menos de ${PARTIAL}.`,
  '',
);
const verdicts = all.map(d => {
  const ex = d.exercises;
  const loose = ex.filter(e => e.cut === 'ejercicio');
  const good = ex.filter(usable);
  const goodTopics = topicCounts(good);
  const top = goodTopics[0];
  const share = top ? top[1] / good.length : 0;
  const whole = loose.length > 0 && loose.length === ex.length;
  const perExam = loose.length / new Set(loose.map(e => e.examId)).size;
  const mocks = whole ? Math.floor(good.length / perExam) : undefined;
  const verdict = mocks !== undefined && mocks >= READY.mocks && share <= READY.maxShare ? 'Lista' : good.length >= PARTIAL ? 'Parcial' : 'No';
  const missing: string[] = [];
  const pages = count(ex, e => e.cut === 'pagina');
  const blocks = count(ex, e => e.cut === 'bloque');
  const noSolution = count(loose, e => !solved(e));
  const autoTopics = count(ex, e => !!e.topicsAuto);
  if (pages) missing.push(`separar ${pages} páginas enteras en ejercicios`);
  if (blocks) missing.push(`separar ${blocks} bloques en ejercicios`);
  if (noSolution) missing.push(`solución en texto para ${noSolution} de ${loose.length} ejercicios sueltos`);
  if (top && share > READY.maxShare) missing.push(`repartir «${top[0]}» (${top[1]} de ${good.length}) en temas del temario`);
  if (autoTopics) missing.push(`revisar ${autoTopics} temas puestos por palabras clave`);
  return { d, good, goodTopics, topicTotal: topicCounts(loose).length, share, mocks, verdict, missing };
});
out(
  table(
    ['Asignatura', 'Útiles', 'Simulacros posibles', 'Temas con útiles', 'Tema más grande', 'Estado', 'Qué falta'],
    verdicts.map(v => [
      name(v.d.subject),
      v.good.length,
      v.mocks ?? '—',
      `${v.goodTopics.length} de ${v.topicTotal}`,
      v.goodTopics[0] ? `${v.goodTopics[0][0]} (${pct(v.goodTopics[0][1], v.good.length)})` : '—',
      `**${v.verdict}**`,
      v.missing.join('; ') || '—',
    ]),
  ),
  '',
);
for (const verdict of ['Lista', 'Parcial', 'No']) {
  const list = verdicts.filter(v => v.verdict === verdict).map(v => name(v.d.subject));
  if (list.length) out(`- **${verdict}**: ${and(list)}.`);
}
out('');

// ——— IA que explica ———
const loose = exercises.filter(e => e.cut === 'ejercicio');
const looseNoText = loose.filter(e => !hasText(e));
const cropCount = new Set(looseNoText.flatMap(e => e.images)).size;
const autoText = count(exercises, e => e.statement?.origin === 'automatica');
const autoPoints = count(exercises, e => e.statement?.origin === 'automatica' && /\bpuntos?\b/i.test(e.statement.text));
const wholeEntries = count(exercises, e => e.cut !== 'ejercicio');
out(
  '## Para que la IA explique ejercicios',
  '',
  'Para explicar bien un ejercicio, la IA necesita el enunciado exacto en texto (con fórmulas) y, a ser posible, la solución. Hoy:',
  '',
  `- **${fmt(looseNoText.length)} de ${fmt(loose.length)} ejercicios sueltos no tienen el enunciado en texto** (${fmt(cropCount)} recortes de imagen). Habría que pasarlos a texto.`,
  `- ${fmt(autoText)} tienen texto sacado automáticamente del PDF (${and(subjectsWith(e => e.statement?.origin === 'automatica'))}). Sirve de base, pero pierde fórmulas, exponentes y figuras: hay que revisarlo. ${fmt(autoPoints)} de ellos dicen la puntuación.`,
  `- ${fmt(wholeEntries)} entradas son bloques o páginas enteras (${and(subjectsWith(e => e.cut !== 'ejercicio'))}). Antes de explicarlas hay que separarlas en ejercicios.`,
  `- Los ${fmt(count(exercises, e => !!e.criteriaImages))} recortes de criterios oficiales también están en imagen.`,
  '',
  '**Propuesta: transcribir una vez y guardarlo en los datos.**',
  '',
  '1. Un script que, por asignatura, mande cada recorte (con su página del PDF, para el contexto) a un modelo con visión y pida el enunciado en Markdown con las fórmulas en LaTeX, la puntuación de cada apartado y una descripción breve de las figuras.',
  '2. Guardar el resultado en una fuente nueva, por ejemplo `src/data/pau-enunciados/<asignatura>.json` (id del ejercicio → texto, puntos, figuras, revisado sí/no). `npm run build:pau` lo une al modelo como `statement`, con un origen nuevo («transcripcion»), y rellena `points`.',
  '3. Revisión humana por muestreo, empezando por las asignaturas con más ejercicios útiles. Lo revisado pasa a «literal».',
  `4. Donde ya hay texto, partir de él: los PDF de \`web/pau/\` tienen capa de texto (se saca con \`pdftotext\`) y ${fmt(count(exams, e => !!e.text) + count(exams, e => !!e.criteriaText))} exámenes y criterios ya tienen su texto en un \`.txt\` (campos \`text\` y \`criteriaText\`), que «Explícame este ejercicio» ya usa.`,
  '5. Las páginas enteras se separan en ejercicios en el mismo paso (el modelo devuelve cada pregunta con su número): ejercicios nuevos con ids nuevos, y la página se queda como está para no perder el progreso guardado.',
  '',
  'Así la IA no tiene que leer imágenes cada vez: lee texto ya revisado, que es más rápido y más barato, y el texto sirve también para buscar.',
  '',
);

// ——— Enlaces externos ———
type Use = { host: string; field: string; n: number };
const uses = new Map<string, Use>();
const note = (field: string, ref: string | undefined) => {
  if (!ref?.startsWith('https://')) return;
  const host = new URL(ref).host;
  const use = uses.get(`${host}|${field}`) ?? { host, field, n: 0 };
  use.n++;
  uses.set(`${host}|${field}`, use);
};
for (const exam of exams) {
  note('PDF del examen', exam.pdf);
  note('criterios', exam.criteria);
  note('procedencia', exam.source.page);
  note('procedencia (archivo)', exam.source.file);
  note('solucionario de la convocatoria', exam.solvedLink);
  note('soluciones por ejercicio', exam.educaiaLink);
}
for (const e of exercises) {
  note('enlace «Original» del ejercicio', e.original);
  note('enunciado en PDF', e.pdf);
  note('solución: enlace', e.solution?.link);
  note('solución en PDF (se ve dentro de la app)', e.solution?.pdf);
  note('solución externa del ejercicio', e.solvedLink);
}
const farmeando = exams.filter(e => e.pdf.startsWith('https://farmeandopau.com'));
const advice: Record<string, string> = {
  'www.juntadeandalucia.es': 'Fuente oficial. Basta con enlazarla: estos PDF ya están copiados en `web/pau/`.',
  'farmeandopau.com': `Web de terceros. Es de donde salen los PDF de ${farmeando.length} exámenes (${and([...new Set(farmeando.map(e => name(e.subject)))])}); los recortes sí están en \`web/pau-practice/\`. **Conviene alojar esos PDF en el repositorio**, descargados de la web oficial de la Junta, para no depender de otra web.`,
  'paracambiarelmundo.com': 'Solucionarios de terceros. Dejarlos como enlace: no son nuestros.',
  'educaia.app': 'Soluciones de terceros. Dejarlas como enlace.',
  'firebasestorage.googleapis.com':
    'PDF de una academia (MENTOOR) con exámenes y soluciones de Dibujo Técnico II; la app muestra las soluciones dentro de un marco. No son nuestros: mejor un enlace o soluciones propias.',
};
out('## Enlaces a webs externas', '');
out(
  table(
    ['Web', 'Para qué', 'Enlaces', 'Recomendación'],
    [...new Set([...uses.values()].map(use => use.host))].map(host => {
      const list = [...uses.values()].filter(use => use.host === host);
      return [host, list.map(use => `${use.field} (${fmt(use.n)})`).join(', '), list.reduce((sum, use) => sum + use.n, 0), advice[host] ?? 'Revisar.'];
    }),
  ),
  '',
);

// ——— Años y convocatorias que faltan ———
out(
  '## Años y convocatorias que faltan',
  '',
  `Se comparan los años ${FIRST_YEAR}–${LAST_YEAR}. Cuando los nombres de un año no dicen la convocatoria, no se puede saber si falta la ordinaria o la extraordinaria: se dice qué hay.`,
  '',
);
for (const d of all) {
  const notes: string[] = [];
  const years = new Set(d.exams.map(e => e.year));
  const absent: number[] = [];
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) if (!years.has(year)) absent.push(year);
  if (absent.length) notes.push(`faltan ${ranges(absent)}`);
  const unknown: number[] = [];
  const models: number[] = [];
  for (const year of [...years].sort()) {
    const ofYear = d.exams.filter(e => e.year === year);
    const calls = new Set(ofYear.map(e => e.call).filter(Boolean));
    if (ofYear.every(e => e.variant === 'modelo')) models.push(year);
    else if (!calls.size) unknown.push(year);
    else {
      const lack = (['ordinaria', 'extraordinaria'] as const).filter(call => !calls.has(call));
      if (lack.length) notes.push(`${year} sin ${lack.join(' ni ')}`);
    }
  }
  if (unknown.length) {
    const variants = [...new Set(d.exams.filter(e => unknown.includes(e.year)).map(e => e.variant ?? 'sin nombre'))];
    notes.push(`${ranges(unknown)}: los nombres no dicen la convocatoria (${and(variants)})`);
  }
  if (models.length) notes.push(`${ranges(models)}: solo modelos de examen`);
  out(`- **${name(d.subject)}**: ${notes.join('; ') || 'completa'}.`);
}
out('');

// ——— Otros problemas ———
const unusedFiles = (() => {
  const used = new Set<string>();
  for (const file of readdirSync(dir))
    for (const match of readFileSync(join(dir, file), 'utf8').matchAll(/"(\/[^"]+)"/g)) {
      const path = localPath(match[1]);
      if (path) used.add(path);
    }
  const files: string[] = [];
  const walk = (path: string) => {
    for (const entry of readdirSync(join(ROOT, 'web', path))) {
      const child = `${path}/${entry}`;
      if (statSync(join(ROOT, 'web', child)).isDirectory()) walk(child);
      else files.push(child);
    }
  };
  for (const folder of ['/pau', '/exercises', '/pau-practice']) if (existsSync(join(ROOT, 'web', folder))) walk(folder);
  return files.filter(file => !used.has(file));
})();
const unusedGroups = new Map<string, number>();
for (const file of unusedFiles) {
  const folder = file.split('/').slice(0, -1).join('/');
  const key = `${file.slice(file.lastIndexOf('.'))} en \`web${folder}/\``;
  unusedGroups.set(key, (unusedGroups.get(key) ?? 0) + 1);
}
const unusedMb = unusedFiles.reduce((sum, file) => sum + statSync(join(ROOT, 'web', file)).size, 0) / 1024 / 1024;
const criteriaAsExams = exams.filter(e => /^criterios\b/i.test(e.session));
const unnamed = exams.filter(e => e.session === 'Modelo oficial');
const groups = (list: { subject: string; year: number }[]) => {
  const counts = new Map<string, number>();
  for (const e of list) counts.set(`${name(e.subject)} ${e.year}`, (counts.get(`${name(e.subject)} ${e.year}`) ?? 0) + 1);
  return and([...counts].sort().map(([key, n]) => `${key}: ${n}`));
};
const mathTopics = ['Funciones y derivadas', 'Integrales', 'Geometría'];
const mathInTech = all.find(d => d.subject === 'tecnologia')?.exercises.filter(e => e.topics.some(topic => mathTopics.includes(topic))) ?? [];
const idTopic = (topic: string) => /^[a-z]+(?:-[a-z]+)*$/.test(topic);
const idTopics = all.filter(d => d.exercises.some(e => e.topics.some(idTopic)));
out(
  '## Otros problemas de los datos',
  '',
  `- **Criterios como exámenes**: ${criteriaAsExams.length} entradas (${groups(criteriaAsExams)}) se llaman «Criterios …» y salen en la Biblioteca como si fueran exámenes. Deberían ser los criterios de su examen.`,
  `- **Exámenes sin nombre**: ${unnamed.length} se llaman solo «Modelo oficial» (${groups(unnamed)}): no se sabe de qué convocatoria son.`,
  `- **Temas equivocados**: ${mathInTech.length} ejercicios de Tecnología e Ingeniería II tienen temas de Matemáticas (${and(mathTopics.map(topic => `«${topic}»`))}). Vienen así de \`web/pau-exercises-extra.json\`.`,
  `- **Temas con nombre de id**: en ${and(idTopics.map(d => name(d.subject)))} los temas son ${and([...new Set(idTopics.flatMap(d => d.exercises.flatMap(e => e.topics.filter(idTopic))))].map(topic => `«${topic}»`))}, no nombres para el alumno.`,
  '- **Nombres de convocatoria sin un formato común**, sobre todo en Inglés («ORD RESER G», «EXTRA-ADMI», «admision SEPT»…). El modelo guarda el nombre publicado y, aparte, la convocatoria, el tipo y la fase cuando se pueden deducir (`call`, `variant`, `phase`).',
  '- **Id repetido (corregido)**: en Historia de España 2023 · Reserva A el PDF oficial numera dos cuestiones como «1». Tenían el mismo id y compartían el progreso; la segunda pasa a `historia-2023-834a5efc8f-breve-1-bis`.',
  `- **Archivos que ningún dato usa**: ${unusedFiles.length} (${unusedMb.toFixed(1)} MB): ${and([...unusedGroups].map(([key, n]) => `${n} ${key}`))}. Son documentos oficiales sin enlazar (sobre todo criterios de corrección y la tabla de la normal): hay que enlazarlos a su examen.`,
  '',
  '## De dónde salen los datos',
  '',
  '`npm run build:pau` lee estas fuentes, las une como lo hacía antes la Biblioteca y escribe `web/pau-data/` (`index.json` con el resumen y un archivo por asignatura). `npm run check:pau` comprueba el resultado.',
  '',
  ...PAU_SOURCES.map(source => `- \`${source}\``),
  '',
);

mkdirSync(join(ROOT, 'docs'), { recursive: true });
writeFileSync(join(ROOT, 'docs/PAU-DATOS.md'), lines.join('\n'));
console.log('docs/PAU-DATOS.md escrito.');
