// Each student on Class Settings' Student Page: whether they see their overall grade, whether their page is paused, and
// what they have done on it.
import type { PageStudent, SeenChange, WaitingQuestion } from '../data-api/pageStudents.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { statusOf } from './reflectionForms.ts';
import { rowsByName } from './students.ts';

export type * from '../data-api/pageStudents.ts';

/** The newest version of each piece they sent. */
function newestSent(classId: ClassId, student: StudentId) {
  const { things, work } = layer();
  const works = new Set(work.list(classId).map(({ id }) => id));
  const newest = new Map<string, { readonly version: number; readonly isLate: boolean }>();
  for (const sent of things.list(classId, 'handin')) {
    if (sent.student !== student || !sent.work || !works.has(sent.work)) continue;
    if (sent.version > (newest.get(sent.work)?.version ?? 0)) newest.set(sent.work, sent);
  }
  return [...newest.values()];
}

const questionsOf = (classId: ClassId, student: StudentId): readonly WaitingQuestion[] =>
  layer()
    .feedback.list(classId)
    .filter(each => each.student === student && each.isWaiting)
    .map(({ followUp, followUpAnswer, question, work, sentAt }) => ({
      words: (followUp && !followUpAnswer ? followUp : question) ?? '',
      piece: (work && layer().work.read(classId, work)?.title) ?? '',
      sent: sentAt,
    }));

/** By last name. */
export const readPageStudents = kept((classId: ClassId): readonly PageStudent[] => {
  const { things, forms } = layer();
  const isShown = things.read(classId, 'class', classId)?.showOverall ?? false;
  const asked = forms
    .list(classId)
    .flatMap(form => [form, ...(form.checkIn ? [form.checkIn] : [])])
    .filter(form => statusOf(classId, form).state === 'open')
    .map(({ id }) => new Set(forms.replies(classId, id).map(({ student }) => student)));
  return rowsByName(classId, 'lastName').map(({ id, firstName, lastName, preferred, showOverall, pagePaused }) => {
    const first = preferred.trim() || firstName.trim();
    const sent = newestSent(classId, id);
    return {
      id,
      firstName: first || lastName.trim(),
      name: `${first} ${lastName.trim()}`.trim(),
      lastName: lastName.trim(),
      grade: showOverall === null ? 'class' : showOverall ? 'show' : 'hide',
      seesGrade: showOverall ?? isShown,
      isPaused: pagePaused,
      sent: sent.length,
      late: sent.filter(({ isLate }) => isLate).length,
      questions: questionsOf(classId, id),
      reflections: { answered: asked.filter(who => who.has(id)).length, of: asked.length },
    };
  });
});

export const mayChangeStudents = (classId: ClassId): boolean => may(classId, 'manage');

/** It all comes with the class. */
export const askForOptions = (_classId: ClassId): Promise<void> => Promise.resolve();

const GRADE = { class: null, show: true, hide: false } as const;

export function changeStudents(classId: ClassId, ids: readonly StudentId[], change: SeenChange): void {
  if (!may(classId, 'manage')) return;
  const put = 'grade' in change ? { showOverall: GRADE[change.grade] } : { pagePaused: change.isPaused };
  for (const id of ids) layer().students.set(classId, id, put);
}
