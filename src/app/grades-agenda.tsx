// Conexión de la Agenda con Notas: en un examen que ya ha pasado, botón "Poner nota"
// o, si ya la tiene, su nota. La nota queda enlazada con el examen (entryId).
import { useState } from 'react';
import { termForDate } from '../lib/grades-alerts';
import type { AgendaEntry } from '../lib/grades-alerts';
import type { GradesSummary } from '../lib/grades-model';
import { NoteDialog } from './grades-subject';
import { formatGrade, todayIso } from './grades-ui';
import type { Mutate } from './grades-ui';

export function ExamGrade({
  entry,
  summary,
  busy,
  mutate,
}: {
  entry: AgendaEntry;
  summary: GradesSummary | null;
  busy: boolean;
  mutate: Mutate;
}) {
  const [open, setOpen] = useState(false);
  if (!summary || entry.kind !== 'exam' || entry.date >= todayIso()) return null;

  // La nota puede estar en otra asignatura si después se cambió la del examen.
  const linkedSubject = summary.subjects.find(subject => subject.items.some(item => item.entryId === entry.id));
  const linked = linkedSubject?.items.find(item => item.entryId === entry.id);
  const subject = linkedSubject ?? summary.subjects.find(item => item.id === entry.subject);
  if (!subject) return null;

  return (
    <>
      <button
        className={'exam-grade' + (linked ? ' graded' : '')}
        disabled={busy}
        onClick={() => setOpen(true)}
        aria-label={linked ? `Nota del examen: ${formatGrade(linked.mark)}. Editar nota` : 'Poner nota a este examen'}
      >
        {linked ? (
          <>
            Nota <b>{formatGrade(linked.mark)}</b>
          </>
        ) : (
          'Poner nota'
        )}
      </button>
      {open && (
        <NoteDialog
          subject={subject}
          item={linked}
          prefill={linked ? undefined : { title: entry.title, date: entry.date, term: termForDate(entry.date), entryId: entry.id }}
          busy={busy}
          mutate={mutate}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
