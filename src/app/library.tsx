// Biblioteca PAU: asignaturas → (temas, exámenes, «Qué cae más») → ejercicios de uno en uno.
// En ordenador e iPad la página no hace scroll: las listas se paginan según el hueco que hay
// (useElementSize + usePages) y los ejercicios se pasan con flechas o con ← → del teclado.
import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronRight, FileText, Image as ImageIcon, RefreshCw, Sparkles, X } from 'lucide-react';
import { colors, subjects } from '../lib/subjects';
import { toneStyle } from './tone';
import { pauTopicName, type PauExam, type PauExercise, type PauFrequency } from '../lib/pau-model';
import { frequencyWarningText, topicShare } from '../lib/pau-frequency';
import { OUT_OF_SYLLABUS_LABEL, exerciseOutOfSyllabus, isOutOfSyllabus, topicGroup } from '../lib/pau-syllabus';
import { usePauLibrary, type LibraryExercise } from './pau-library';
import { ExamAnswers, ExternalAnswer, ReadingKey, hasLinkedAnswer } from './exam-answers';
import { ExamStatement } from './exam-statement';
import { Pager, Tabs, fitCount, useElementSize, useFitScreen, usePages } from './fit-screen';
import { Modal } from './grades-ui';

type SubjectTab = 'temas' | 'examenes' | 'frecuencia';
type Route =
  | { kind: 'root' }
  | { kind: 'subject'; subject: string; tab: SubjectTab }
  | { kind: 'topic'; subject: string; tab: SubjectTab; topic: string }
  | { kind: 'exam'; subject: string; tab: SubjectTab; exam: string }
  | { kind: 'exercise'; subject: string; exercise: string };

export type LibraryTarget = { subject: string; exercise: string } | null;

const SUBJECT_TABS: { id: SubjectTab; label: string }[] = [
  { id: 'temas', label: 'Temas' },
  { id: 'examenes', label: 'Exámenes' },
  { id: 'frecuencia', label: 'Qué cae más' },
];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const yearsText = (years?: [number, number]) => (!years ? '' : years[0] === years[1] ? `${years[0]}` : `${years[0]}–${years[1]}`);

/** Rejilla que se reparte el hueco: tantas columnas y filas de tarjetas como caben; el resto, en páginas. */
function useGrid(total: number, card: { width: number; height: number; gap: number; maxCols: number }) {
  const fit = useFitScreen();
  const [ref, size] = useElementSize<HTMLDivElement>();
  const measured = fit && size.height > 0;
  const cols = Math.min(card.maxCols, fitCount(size.width, card.width, card.gap));
  const rows = fitCount(size.height, card.height, card.gap);
  const pages = usePages(total, measured ? cols * rows : total);
  const style: CSSProperties | undefined = measured
    ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }
    : undefined;
  return { ref, style, ...pages };
}

/** Lista de filas de alto fijo, paginada igual. */
function useRows(total: number, rowHeight: number, gap: number) {
  const fit = useFitScreen();
  const [ref, size] = useElementSize<HTMLOListElement>();
  const measured = fit && size.height > 0;
  return { ref, ...usePages(total, measured ? fitCount(size.height, rowHeight, gap) : total) };
}

/** «Este tema ha salido en el 80 % de los exámenes», si los datos de la asignatura son fiables. */
function shareOf(exercise: PauExercise, frequency: PauFrequency | undefined, currentTopic?: string) {
  if (!frequency || frequency.warning || !frequency.exams) return null;
  const rows = new Map(frequency.topics.map(row => [row.topic, row]));
  const topic = currentTopic && exercise.topics.includes(currentTopic) ? currentTopic : exercise.topics.find(t => rows.get(t) && !rows.get(t)!.generic);
  const row = topic ? rows.get(topic) : undefined;
  if (!topic || !row || row.generic) return null;
  const percent = topicShare(row.exams, frequency.exams);
  return {
    text:
      topic === currentTopic
        ? `Este tema ha salido en el ${percent} % de los exámenes`
        : `«${pauTopicName(topic)}» ha salido en el ${percent} % de los exámenes`,
    title: `${row.exams} de ${frequency.exams} exámenes de ${yearsText(frequency.years)} · última vez: ${row.last}`,
  };
}

export default function Library({
  signedIn,
  busy,
  allowed,
  progress,
  mutate,
  onHelp,
  paused,
  onError,
  target,
}: {
  signedIn: boolean;
  busy: boolean;
  allowed: string[];
  progress: Record<string, string>;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  onHelp: (exercise: LibraryExercise) => void;
  /** Hay un panel encima (Explícame): las flechas del teclado no cambian de ejercicio. */
  paused: boolean;
  onError: (message: string) => void;
  /** Abrir un ejercicio concreto (desde una tarjeta del chat). */
  target: LibraryTarget;
}) {
  const [route, setRoute] = useState<Route>(target ? { kind: 'exercise', ...target } : { kind: 'root' });
  const [year, setYear] = useState('all');
  const [viewer, setViewer] = useState<PauExam | null>(null);
  const [answersOf, setAnswersOf] = useState<PauExam | null>(null);
  const subject = route.kind === 'root' ? '' : route.subject;
  const library = usePauLibrary(subject, onError);
  const name = subjects[subject] ?? '';

  function go(next: Route) {
    setRoute(next);
    setYear('all');
  }
  const tab = route.kind === 'root' || route.kind === 'exercise' ? 'temas' : route.tab;
  const toSubject = () => go({ kind: 'subject', subject, tab });

  const exam = route.kind === 'exam' ? library.examById.get(route.exam) : undefined;
  const title =
    route.kind === 'topic'
      ? pauTopicName(route.topic)
      : route.kind === 'exam'
        ? exam
          ? `${exam.year} · ${exam.session}`
          : 'Examen'
        : route.kind === 'exercise'
          ? 'Ejercicio'
          : '';

  return (
    <div className="library">
      <nav className="breadcrumbs" aria-label="Dónde estás">
        <button type="button" onClick={() => go({ kind: 'root' })}>
          Asignaturas
        </button>
        {subject && (
          <>
            <ChevronRight size={13} />
            <button type="button" onClick={toSubject}>
              {name}
            </button>
          </>
        )}
        {title && (
          <>
            <ChevronRight size={13} />
            <span>{title}</span>
          </>
        )}
      </nav>
      {route.kind === 'root' ? (
        <SubjectGrid allowed={allowed} library={library} onOpen={s => go({ kind: 'subject', subject: s, tab: 'temas' })} />
      ) : route.kind === 'subject' ? (
        <SubjectView
          subject={subject}
          tab={route.tab}
          year={year}
          library={library}
          onTab={t => go({ kind: 'subject', subject, tab: t })}
          onYear={setYear}
          onTopic={topic => go({ kind: 'topic', subject, tab: route.tab, topic })}
          onExam={id => go({ kind: 'exam', subject, tab: route.tab, exam: id })}
          onPdf={setViewer}
          onAnswers={setAnswersOf}
        />
      ) : (
        <ExerciseViewer
          key={route.kind === 'topic' ? 'topic:' + route.topic : route.kind === 'exam' ? 'exam:' + route.exam : 'exercise:' + route.exercise}
          route={route}
          year={year}
          onYear={setYear}
          library={library}
          signedIn={signedIn}
          busy={busy}
          progress={progress}
          mutate={mutate}
          onHelp={onHelp}
          paused={paused || !!viewer || !!answersOf}
        />
      )}
      {viewer && <PdfViewer exam={viewer} onClose={() => setViewer(null)} />}
      {answersOf && (
        <Modal title={`Soluciones · ${answersOf.year} · ${answersOf.session}`} onClose={() => setAnswersOf(null)}>
          <div className="library-answers">
            <ExamAnswers exam={answersOf} exercises={library.byExam.get(answersOf.id) ?? []} />
          </div>
        </Modal>
      )}
    </div>
  );
}

type LibraryData = ReturnType<typeof usePauLibrary>;

function SubjectGrid({ allowed, library, onOpen }: { allowed: string[]; library: LibraryData; onOpen: (subject: string) => void }) {
  const list = Object.keys(subjects).filter(s => allowed.includes(s));
  const grid = useGrid(list.length, { width: 230, height: 140, gap: 18, maxCols: 4 });
  return (
    <>
      <div className="library-body">
        <div className="library-grid subject-grid root-subjects" ref={grid.ref} style={grid.style}>
          {list.slice(grid.start, grid.end).map(s => {
            const summary = library.summary(s);
            return (
              <button type="button" className="subject-card tone" style={toneStyle(colors[s])} onClick={() => onOpen(s)} key={s}>
                <BookOpen size={30} />
                <ArrowUpRight size={22} />
                <strong>{subjects[s]}</strong>
                <small>{summary ? `${plural(summary.exams, 'examen', 'exámenes')} · ${yearsText(summary.years)}` : ' '}</small>
              </button>
            );
          })}
        </div>
      </div>
      <div className="library-foot">
        <Pager page={grid.page} pages={grid.pages} onChange={grid.setPage} label="Asignaturas" />
      </div>
    </>
  );
}

function SubjectView({
  subject,
  tab,
  year,
  library,
  onTab,
  onYear,
  onTopic,
  onExam,
  onPdf,
  onAnswers,
}: {
  subject: string;
  tab: SubjectTab;
  year: string;
  library: LibraryData;
  onTab: (tab: SubjectTab) => void;
  onYear: (year: string) => void;
  onTopic: (topic: string) => void;
  onExam: (id: string) => void;
  onPdf: (exam: PauExam) => void;
  onAnswers: (exam: PauExam) => void;
}) {
  const summary = library.summary(subject);
  return (
    <>
      <div className="library-head">
        <div>
          <h2>{subjects[subject]}</h2>
          {summary && (
            <p>
              {plural(summary.exams, 'examen', 'exámenes')} · {plural(summary.exercises, 'entrada', 'entradas')} · {yearsText(summary.years)}
            </p>
          )}
        </div>
        <Tabs tabs={SUBJECT_TABS} value={tab} onChange={onTab} label="Qué ver" />
      </div>
      {library.loading ? (
        <div className="library-body" aria-busy="true">
          <p className="library-loading">Cargando…</p>
        </div>
      ) : tab === 'temas' ? (
        <TopicGrid subject={subject} library={library} onTopic={onTopic} />
      ) : tab === 'examenes' ? (
        <ExamGrid subject={subject} year={year} library={library} onYear={onYear} onExam={onExam} onPdf={onPdf} onAnswers={onAnswers} />
      ) : (
        <FrequencyView subject={subject} frequency={library.frequency} onTopic={onTopic} />
      )}
    </>
  );
}

function TopicGrid({ subject, library, onTopic }: { subject: string; library: LibraryData; onTopic: (topic: string) => void }) {
  // Lo que ya no entra en la PAU, al final.
  const topicsInOrder = [...library.topics].sort((a, b) => Number(isOutOfSyllabus(subject, a)) - Number(isOutOfSyllabus(subject, b)));
  const grid = useGrid(topicsInOrder.length, { width: 220, height: 112, gap: 14, maxCols: 4 });
  return (
    <>
      <div className="library-body">
        <div className="library-grid topic-grid" ref={grid.ref} style={grid.style}>
          {topicsInOrder.slice(grid.start, grid.end).map(topic => {
            const list = library.exercises.filter(e => e.topics.includes(topic));
            return (
              <button type="button" className="subject-card tone" style={toneStyle(colors[subject])} key={topic} onClick={() => onTopic(topic)}>
                <ArrowUpRight size={20} />
                <strong>{pauTopicName(topic)}</strong>
                <small>
                  <TopicTags subject={subject} topic={topic} />
                  {plural(list.length, 'entrada', 'entradas')} · {list.filter(e => e.solution).length} con solución
                </small>
              </button>
            );
          })}
        </div>
      </div>
      <div className="library-foot">
        <Pager page={grid.page} pages={grid.pages} onChange={grid.setPage} label="Temas" />
      </div>
    </>
  );
}

const hasExamAnswers = (exam: PauExam, exercises: PauExercise[]) =>
  !!(exam.keys?.reading || exam.keys?.grammar || exam.solvedLink || exam.educaiaLink || exercises.some(e => e.solution));

function YearSelect({ years, value, onChange }: { years: number[]; value: string; onChange: (year: string) => void }) {
  return (
    <select className="library-year" aria-label="Filtrar por año" value={value} onChange={e => onChange(e.target.value)}>
      <option value="all">Todos los años</option>
      {[...new Set(years)]
        .sort((a, b) => b - a)
        .map(y => (
          <option key={y}>{y}</option>
        ))}
    </select>
  );
}

function ExamGrid({
  subject,
  year,
  library,
  onYear,
  onExam,
  onPdf,
  onAnswers,
}: {
  subject: string;
  year: string;
  library: LibraryData;
  onYear: (year: string) => void;
  onExam: (id: string) => void;
  onPdf: (exam: PauExam) => void;
  onAnswers: (exam: PauExam) => void;
}) {
  const list = library.exams.filter(exam => year === 'all' || exam.year === +year);
  const grid = useGrid(list.length, { width: 230, height: 132, gap: 14, maxCols: 4 });
  return (
    <>
      <div className="library-body">
        {list.length ? (
          <div className="library-grid exam-grid" ref={grid.ref} style={grid.style}>
            {list.slice(grid.start, grid.end).map(exam => {
              const exercises = library.byExam.get(exam.id) ?? [];
              return (
                <article className="panel exam" key={exam.id}>
                  <div className="exam-meta">
                    <span className="tone" style={toneStyle(colors[subject])}>{exam.year}</span>
                  </div>
                  <h3>{exam.session}</h3>
                  <div className="exam-actions">
                    {exercises.length > 0 && (
                      <button type="button" className="text-button" onClick={() => onExam(exam.id)}>
                        Practicar ({exercises.length})
                      </button>
                    )}
                    <button type="button" className="text-button" onClick={() => onPdf(exam)}>
                      <FileText size={14} /> PDF
                    </button>
                    {hasExamAnswers(exam, exercises) && (
                      <button type="button" className="text-button" onClick={() => onAnswers(exam)}>
                        Soluciones
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty">No hay exámenes de ese año.</div>
        )}
      </div>
      <div className="library-foot">
        <YearSelect years={library.exams.map(exam => exam.year)} value={year} onChange={onYear} />
        <Pager page={grid.page} pages={grid.pages} onChange={grid.setPage} label="Exámenes" />
      </div>
    </>
  );
}

type FrequencyRow = PauFrequency['topics'][number];
type FrequencyOrder = 'siempre' | 'nuevo';
const ORDER_TABS: { id: FrequencyOrder; label: string }[] = [
  { id: 'siempre', label: 'Desde siempre' },
  { id: 'nuevo', label: 'Modelo nuevo' },
];

/** Etiquetas discretas de un tema: grupo del temario (Filosofía) o fuera del temario. */
function TopicTags({ subject, topic }: { subject: string; topic: string }) {
  const group = topicGroup(subject, topic);
  if (isOutOfSyllabus(subject, topic)) return <span className="topic-tag off">{OUT_OF_SYLLABUS_LABEL}</span>;
  return group ? <span className="topic-tag">{group}</span> : null;
}

function FrequencyView({ subject, frequency, onTopic }: { subject: string; frequency?: PauFrequency; onTopic: (topic: string) => void }) {
  const name = subjects[subject];
  const [order, setOrder] = useState<FrequencyOrder>('siempre');
  // Segundo nivel: tipos de ejercicio de un tema (se rellenan en la fase de datos).
  const [open, setOpen] = useState<FrequencyRow | null>(null);
  const specific = frequency?.topics.filter(t => !t.generic) ?? [];
  const generic = frequency?.topics.filter(t => t.generic) ?? [];
  const warning = frequency?.warning;
  const recent = frequency?.recent?.exams ? frequency.recent : null;
  // Sin porcentajes, el orden por frecuencia también engañaría: por nombre. Lo que está fuera del temario, al final.
  const rows = warning
    ? [...specific].sort((a, b) => Number(!!a.outOfSyllabus) - Number(!!b.outOfSyllabus) || pauTopicName(a.topic).localeCompare(pauTopicName(b.topic), 'es'))
    : order === 'nuevo' && recent
      ? [...specific].sort((a, b) => Number(!!a.outOfSyllabus) - Number(!!b.outOfSyllabus) || (b.recent ?? 0) - (a.recent ?? 0) || b.exams - a.exams)
      : specific;
  const shown = open ? (open.types ?? []).map(t => ({ ...t, topic: t.type })) : rows;
  const list = useRows(shown.length, 46, 6);
  if (!frequency) return <div className="library-body empty">No hay datos de esta asignatura.</div>;
  const since = recent ? `${recent.from}→` : '';
  return (
    <>
      <div className="frequency-head">
        <p className={warning ? 'frequency-intro warning' : 'frequency-intro'}>
          {open
            ? `${pauTopicName(open.topic)}: tipos de ejercicio`
            : warning
              ? frequencyWarningText(warning, name)
              : `En cuántos de los ${frequency.exams} exámenes de ${yearsText(frequency.years)} ha salido cada tema (sin modelos)${recent ? ` y en cuántos de los ${recent.exams} del modelo nuevo (${since})` : ''}.`}
        </p>
        {open ? (
          <button type="button" className="text-button" onClick={() => setOpen(null)}>
            <ArrowLeft size={14} /> Todos los temas
          </button>
        ) : (
          !warning && recent && <Tabs tabs={ORDER_TABS} value={order} onChange={setOrder} label="Ordenar por" />
        )}
      </div>
      <div className="library-body">
        <ol className={warning ? 'frequency-list plain' : 'frequency-list'} ref={list.ref}>
          {!warning && (
            <li className="frequency-columns" aria-hidden="true">
              <span>{open ? 'Tipo' : 'Tema'}</span>
              <span>Desde siempre</span>
              <span>{recent ? `Modelo nuevo (${since})` : ''}</span>
              <span />
            </li>
          )}
          {shown.slice(list.start, list.end).map(row => {
            const percent = topicShare(row.exams, frequency.exams);
            const newPercent = recent && row.recent != null ? topicShare(row.recent, recent.exams) : null;
            const types = !open && 'types' in row && row.types?.length ? row : null;
            const label = warning
              ? `${pauTopicName(row.topic)}: última vez en ${row.last}`
              : `${pauTopicName(row.topic)}: en ${row.exams} de ${frequency.exams} exámenes (${percent} %)` +
                (newPercent != null ? `; en el modelo nuevo, en ${row.recent} de ${recent!.exams} (${newPercent} %)` : '') +
                `; última vez en ${row.last}`;
            return (
              <li key={row.topic}>
                <button type="button" onClick={() => (types ? setOpen(types as FrequencyRow) : onTopic(open ? open.topic : row.topic))} aria-label={label} title={label}>
                  <span className="frequency-topic">
                    {pauTopicName(row.topic)}
                    {!open && <TopicTags subject={subject} topic={row.topic} />}
                  </span>
                  {!warning && (
                    <>
                      <span className="frequency-share">
                        <span className="frequency-bar" aria-hidden="true">
                          <span style={{ width: `${Math.max(percent, 1)}%` }} />
                        </span>
                        <b>{percent} %</b>
                      </span>
                      <span className="frequency-share recent">
                        {newPercent != null ? (
                          <>
                            <span className="frequency-bar" aria-hidden="true">
                              <span style={{ width: `${Math.max(newPercent, 1)}%` }} />
                            </span>
                            <b>{newPercent} %</b>
                          </>
                        ) : recent ? (
                          <b className="none">—</b>
                        ) : null}
                      </span>
                    </>
                  )}
                  <small>
                    {types ? (
                      <>
                        {types.types!.length} {types.types!.length === 1 ? 'tipo' : 'tipos'} <ChevronRight size={12} />
                      </>
                    ) : (
                      `última vez: ${row.last}`
                    )}
                  </small>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="library-foot">
        {!warning && !open && generic.length > 0 && (
          <p className="frequency-note">
            {generic.map(t => `«${pauTopicName(t.topic)}»`).join(', ')} no {generic.length === 1 ? 'entra' : 'entran'}:{' '}
            {generic.length === 1 ? 'agrupa' : 'agrupan'} preguntas de varios temas.
          </p>
        )}
        <Pager page={list.page} pages={list.pages} onChange={list.setPage} label="Temas" />
      </div>
    </>
  );
}

function ExerciseViewer({
  route,
  year,
  onYear,
  library,
  signedIn,
  busy,
  progress,
  mutate,
  onHelp,
  paused,
}: {
  route: Extract<Route, { kind: 'topic' | 'exam' | 'exercise' }>;
  year: string;
  onYear: (year: string) => void;
  library: LibraryData;
  signedIn: boolean;
  busy: boolean;
  progress: Record<string, string>;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  onHelp: (exercise: LibraryExercise) => void;
  paused: boolean;
}) {
  const [at, setAt] = useState(0);
  const all =
    route.kind === 'exercise'
      ? library.exercises.filter(e => e.id === route.exercise)
      : route.kind === 'exam'
        ? (library.byExam.get(route.exam) ?? [])
        : library.exercises.filter(e => e.topics.includes(route.topic)).sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  const list = route.kind === 'topic' ? all.filter(e => year === 'all' || e.year === +year) : all;
  const index = Math.min(at, Math.max(0, list.length - 1));
  const exercise = list[index];

  // Otro año: se vuelve al primero.
  const changeYear = (value: string) => {
    setAt(0);
    onYear(value);
  };

  // ← → en el teclado, salvo escribiendo o con una ventana abierta.
  useEffect(() => {
    if (paused || list.length < 2) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const where = event.target as HTMLElement | null;
      if (where?.closest('input, select, textarea, [contenteditable="true"]') || document.querySelector('.overlay')) return;
      event.preventDefault();
      setAt(current => Math.max(0, Math.min(list.length - 1, Math.min(current, list.length - 1) + (event.key === 'ArrowLeft' ? -1 : 1))));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, list.length]);

  const subjectName = subjects[route.subject];
  const exam = route.kind === 'exam' ? library.examById.get(route.exam) : undefined;
  const heading =
    route.kind === 'topic'
      ? pauTopicName(route.topic)
      : route.kind === 'exam'
        ? exam
          ? `${exam.year} · ${exam.session}`
          : 'Examen'
        : exercise
          ? `${exercise.number}`
          : 'Ejercicio';
  const detail =
    route.kind === 'exercise'
      ? exercise
        ? `${subjectName} · ${exercise.year}, ${exercise.session} · ${exercise.topics.map(pauTopicName).join(', ')}`
        : subjectName
      : `${subjectName} · ${plural(list.length, route.kind === 'exam' ? 'ejercicio' : 'entrada', route.kind === 'exam' ? 'ejercicios' : 'entradas')}`;

  return (
    <>
      <div className="library-head">
        <div>
          <h2>{heading}</h2>
          <p>{detail}</p>
        </div>
        <div className="library-tools">
          {route.kind === 'topic' && <YearSelect years={all.map(e => e.year)} value={year} onChange={changeYear} />}
          {list.length > 1 && (
            <div className="exercise-pager" title="También con las flechas ← → del teclado">
              <Pager page={index} pages={list.length} onChange={setAt} label="Ejercicios" />
            </div>
          )}
        </div>
      </div>
      <div className="library-body">
        {library.loading ? (
          <p className="library-loading" aria-busy="true">
            Cargando…
          </p>
        ) : exercise ? (
          <ExerciseCard
            key={exercise.id}
            exercise={exercise}
            number={index + 1}
            subject={route.subject}
            share={shareOf(exercise, library.frequency, route.kind === 'topic' ? route.topic : undefined)}
            exam={library.examById.get(exercise.examId)}
            transcript={library.transcript(exercise.id)}
            signedIn={signedIn}
            busy={busy}
            status={progress[exercise.id]}
            mutate={mutate}
            onHelp={onHelp}
          />
        ) : (
          <div className="empty">
            {route.kind === 'topic' && year !== 'all' ? 'No hay ejercicios de ese año en este tema.' : 'No se encuentra este ejercicio.'}
          </div>
        )}
      </div>
    </>
  );
}

function ExerciseCard({
  exercise: e,
  number,
  subject,
  share,
  exam,
  transcript,
  signedIn,
  busy,
  status,
  mutate,
  onHelp,
}: {
  exercise: PauExercise;
  number: number;
  subject: string;
  share: { text: string; title: string } | null;
  exam?: PauExam;
  /** Enunciado en texto revisado y fiable (si no, la imagen o el PDF). */
  transcript?: string;
  signedIn: boolean;
  busy: boolean;
  status?: string;
  mutate: (body: Record<string, unknown>) => Promise<boolean>;
  onHelp: (exercise: LibraryExercise) => void;
}) {
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState(false);
  const [original, setOriginal] = useState(false);
  const solution = e.solution;
  return (
    <article className={'panel exercise-card' + (open ? ' with-solution' : '')}>
      <header>
        <div>
          <span className="exercise-index tone" style={toneStyle(colors[subject])}>
            {String(number).padStart(2, '0')}
          </span>
          <div>
            <h3>
              {e.number}
              {exerciseOutOfSyllabus(subject, e.topics) && <span className="topic-tag off">{OUT_OF_SYLLABUS_LABEL}</span>}
            </h3>
            <p>
              {e.year} · {e.session}
            </p>
            {share && (
              <p className="topic-share" title={share.title}>
                {share.text}
              </p>
            )}
          </div>
        </div>
        <div className="exercise-status">
          <button
            type="button"
            aria-pressed={status === 'done'}
            disabled={!signedIn || busy}
            className={status === 'done' ? 'checked' : ''}
            onClick={() => mutate({ action: 'progress', id: e.id, status: status === 'done' ? 'pending' : 'done' })}
          >
            <Check size={16} />
            Hecho
          </button>
          <button
            type="button"
            aria-pressed={status === 'review'}
            className={status === 'review' ? 'checked' : ''}
            disabled={!signedIn || busy}
            onClick={() => mutate({ action: 'progress', id: e.id, status: status === 'review' ? 'pending' : 'review' })}
          >
            <RefreshCw size={14} />
            Repetir
          </button>
        </div>
      </header>
      <div className="exercise-body">
        <div className={'exercise-content' + (transcript ? ' with-text' : '')}>
          {transcript && (
            <button type="button" className="exam-source" aria-pressed={original} onClick={() => setOriginal(!original)}>
              {original ? <FileText size={14} /> : <ImageIcon size={14} />}
              {original ? 'Ver texto' : 'Ver original'}
            </button>
          )}
          {transcript && !original ? (
            <ExamStatement text={transcript} subject={subject} images={e.images} alt={'Original · ' + e.number} />
          ) : (
            <OriginalStatement exercise={e} />
          )}
          {e.officialKey && <ReadingKey answerKey={exam?.keys?.[e.officialKey]} grammar={e.officialKey === 'grammar'} />}
          <ExternalAnswer href={e.solvedLink} />
        </div>
        {open && (
          <div className="solution" role="region" aria-label="Respuesta">
            <span className="pill">{solution ? 'SOLUCIÓN DE ' + solution.source.toUpperCase() : 'RESOLUCIÓN PENDIENTE'}</span>
            {solution ? (
              <>
                <p className="result" style={{ whiteSpace: 'pre-line' }}>
                  {solution.text}
                </p>
                {solution.pdf && <iframe className="sheet-view" title={'Solución · ' + e.number} src={solution.pdf} loading="lazy" />}
                {solution.link && (
                  <a href={solution.link} target="_blank" rel="noreferrer">
                    Abrir solución original ↗
                  </a>
                )}
                {solution.images?.map(image => (
                  <img key={image.src} src={image.src} alt={image.alt} />
                ))}
                <small>{solution.review}</small>
                <button type="button" hidden={!solution.steps.length} className="text-button steps-toggle" onClick={() => setSteps(!steps)}>
                  {steps ? 'Ocultar desarrollo' : 'Ver resolución paso a paso'}
                  <ChevronDown size={15} />
                </button>
                {steps && (
                  <ol>
                    {solution.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                )}
              </>
            ) : (
              <p>Todavía no hay una solución individual revisada para este ejercicio. No mostramos una respuesta generada sin comprobar.</p>
            )}
            {!!e.criteriaImages?.length && (
              <div className="criteria-crops">
                <span className="pill">CRITERIOS OFICIALES DE CORRECCIÓN</span>
                {e.criteriaImages.map(src => (
                  <img key={src} src={src} alt={'Criterios oficiales · ' + e.number} loading="lazy" />
                ))}
              </div>
            )}
            {exam?.criteria && (
              <a className="text-button" href={exam.criteria} target="_blank" rel="noreferrer">
                Consultar criterios oficiales del examen ↗
              </a>
            )}
          </div>
        )}
      </div>
      <div className="exercise-controls">
        <a href={e.original} target="_blank" rel="noreferrer">
          Original {e.page ? '· pág. ' + e.page : 'del examen'} ↗
        </a>
        {signedIn && (
          <button type="button" className="ai-open" onClick={() => onHelp(transcript ? { ...e, transcript } : e)}>
            <Sparkles size={15} />
            Explícame
          </button>
        )}
        {(solution || !hasLinkedAnswer(e)) && (
          <button type="button" className="primary" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Ocultar respuesta' : solution ? 'Ver resultado' : 'Resultado pendiente'}
            <ChevronDown size={15} />
          </button>
        )}
      </div>
    </article>
  );
}

/** El enunciado como está en el original: PDF, texto propio, imágenes o transcripción automática. */
function OriginalStatement({ exercise: e }: { exercise: PauExercise }) {
  return (
    <>
      {e.cut === 'pagina' && (
        <p className="transcription-warning">Sección original por tema y página: incluye varias preguntas, todavía no separadas individualmente.</p>
      )}
      {e.context && <p>{e.context}</p>}
      {e.pdf ? (
        <iframe title={e.number} className="sheet-view" src={e.pdf} loading="lazy" />
      ) : e.statement && e.statement.origin !== 'automatica' ? (
        <p>{e.statement.text}</p>
      ) : e.images.length ? (
        e.images.map(src => <img key={src} src={src} alt={'Enunciado original · ' + e.number} loading="lazy" />)
      ) : e.statement ? (
        <>
          <p className="transcription-warning">Transcripción automática; fórmulas y figuras pendientes de maquetación. Comprueba el original.</p>
          <pre>{e.statement.text}</pre>
        </>
      ) : (
        <p>Esta entrada está indexada por tema y página. La separación del enunciado individual está pendiente; consulta el original.</p>
      )}
    </>
  );
}

function PdfViewer({ exam, onClose }: { exam: PauExam; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay">
      <section className="pdf-modal" role="dialog" aria-modal="true" aria-label="Examen completo">
        <div className="panel-head">
          <h3>
            {subjects[exam.subject]} · {exam.year} · {exam.session}
          </h3>
          <button type="button" className="icon" aria-label="Cerrar examen" onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="pdf-links">
          <a href={exam.pdf} target="_blank" rel="noreferrer">
            Abrir PDF ↗
          </a>
          {exam.criteria && (
            <a href={exam.criteria} target="_blank" rel="noreferrer">
              Criterios oficiales ↗
            </a>
          )}
          <a href={exam.source.file ?? exam.source.page} target="_blank" rel="noreferrer">
            Procedencia ↗
          </a>
        </div>
        <iframe src={exam.pdf} title="Examen original completo" />
      </section>
    </div>
  );
}
