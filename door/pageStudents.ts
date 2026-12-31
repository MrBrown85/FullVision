// Each student on Class Settings' Student Page: whether they see their overall grade, whether their page is paused, and
// what they have done on it.
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { statusOf } from './reflectionForms.ts';
import { rowsByName } from './students.ts';

/** A student's own overall grade setting, over the class's. */
export type OwnGrade = 'class' | 'show' | 'hide';

export interface WaitingQuestion {
  readonly words: string;
  /** The piece it is about, or ''. */
  readonly piece: string;
  /** The moment it was sent. */
  readonly sent: string;
}

interface AnsweredCount {
  readonly answered: number;
  readonly of: number;
}

export interface PageStudent {
  readonly id: StudentId;
  readonly firstName: string;
  /** "Rowan Fairweather" */
  readonly name: string;
  readonly lastName: string;
  readonly grade: OwnGrade;
  /** Whether they see it, all told. */
  readonly seesGrade: boolean;
  readonly isPaused: boolean;
  /** Pieces sent, a revision counted once, and how many of them late. */
  readonly sent: number;
  readonly late: number;
  readonly questions: readonly WaitingQuestion[];
  /** Of the reflections students see now. Null until they have been read. */
  readonly reflections: AnsweredCount | null;
}

export type SeenChange = { readonly grade: OwnGrade } | { readonly isPaused: boolean };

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
