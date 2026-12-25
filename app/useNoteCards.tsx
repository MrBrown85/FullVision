import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { readClassObservations, readToday } from '../data-api/classObservations.ts';
import { readTerms } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { readMap } from '../data-api/observations.ts';
import type { Student } from '../data-api/students.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { cardMaker } from '../features/observations/model/feed.ts';
import { useOpenLists } from '../features/observations/web/FollowUps.tsx';
import type { CardActions } from '../features/observations/web/ObservationCard.tsx';
import { ObservationCard } from '../features/observations/web/ObservationCard.tsx';
import { OpenNote } from '../features/observations/web/OpenNote.tsx';
import { useEditObservation } from '../features/observations/web/useEditObservation.tsx';
import { LABELS } from '../features/student/model/labels.ts';
import type { Ways } from '../features/student/web/ways.ts';
import { STARTERS_PAGE } from './pages.ts';

const shortDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric' });

/** The Observations page's own box and cards, for one student's page. `box` is what opens over it. */
export function useNoteCards(
  classId: ClassId,
  student: Student,
): Pick<Ways, 'noteBox' | 'noteCard'> & { box: ReactNode } {
  const navigate = useNavigate();
  const lists = useOpenLists();
  const { box, edit, followUp, remove } = useEditObservation(classId, { onFollowUp: lists.show });
  const noticed = {
    notes: useDoor(() => readClassObservations(classId)),
    students: useDoor(() => readStudents(classId, 'lastName')),
    terms: useDoor(() => readTerms(classId)),
    map: useDoor(() => readMap(classId)),
    today: useDoor(() => readToday(classId)),
  };
  const noteBox: Ways['noteBox'] = mapLineId => (
    <OpenNote
      key={`${student.id}|${mapLineId ?? ''}`}
      classId={classId}
      {...(mapLineId === null && { hint: LABELS.noteHint })}
      about={{ students: [student], assessment: null, mapLineId, isAlwaysOpen: mapLineId === null }}
      onEditStarters={() => void navigate({ to: STARTERS_PAGE }).catch(reportError)}
    />
  );
  const noteCard: Ways['noteCard'] = (note, { uncovered, onShow }) => {
    const card = cardMaker(noticed, [...uncovered])(note);
    const isShown = uncovered.has(card.key);
    const back = (from: HTMLElement) => () => from.focus();
    const on: CardActions = {
      edit: (which, from) => edit(which, isShown, back(from)),
      followUp: (which, id, from) => followUp(which, id, isShown, back(from)),
      remove: which => remove(which, which.followUps.list.length),
      toggleFollowUps: which => lists.toggle(which.key),
    };
    return (
      <ObservationCard
        // Every note here is the same student's: its day tells them apart.
        card={{ ...card, name: shortDay.format(new Date(`${note.day}T12:00:00Z`)) }}
        onToggle={() => onShow(card.key)}
        by={null}
        isFollowUpsOpen={lists.isOpen(card.key)}
        isRevealed={false}
        on={on}
      />
    );
  };
  return { box, noteBox, noteCard };
}
