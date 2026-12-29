// Student Work, and Handouts and Links, as the form shows them.
import { hasQuiz } from '../../../data-api/grading.ts';
import type { Handout } from '../../../data-api/handouts.ts';
import { offersHandouts } from '../../../data-api/handouts.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { WorkKind } from '../../../data-api/workAsked.ts';
import { readWorkOffer, termEnd } from '../../../data-api/workAsked.ts';
import type { AssessmentForm } from '../model/form.ts';
import { handoutWords } from '../model/handouts.ts';
import { LABELS } from '../model/labels.ts';
import { dueWords, kindTicks, minutesWords, peekButtons } from '../model/studentWork.ts';
import { chosenOf, seenByWords } from '../model/together.ts';

interface KindTickShown {
  readonly id: WorkKind;
  readonly name: string;
  readonly isOn: boolean;
  readonly canChange: boolean;
}

interface PeekButton {
  readonly id: WorkKind;
  readonly name: string;
}

/** The student's own card for this work, as the first student it is for will see it. */
interface WorkPeek {
  /** "Maya Sees" */
  readonly who: string;
  readonly category: string;
  readonly module: string;
  readonly title: string;
  readonly isUntitled: boolean;
  readonly due: string;
  readonly hint: string;
  readonly buttons: readonly PeekButton[];
  readonly hasGroups: boolean;
  /** Under the card: who else sees it. '' for everyone. */
  readonly seenBy: string;
}

export interface WorkAskedShown {
  readonly takes: boolean;
  readonly kinds: readonly KindTickShown[];
  /** "8 Min", or No Limit. '' while no recording is asked for. */
  readonly minutes: string;
  readonly isLeast: boolean;
  /** In All or Each Student, for a limit on pair or group work. */
  readonly hasEach: boolean;
  readonly isEach: boolean;
  readonly hasLate: boolean;
  readonly takesLate: boolean;
  /** The day it closes. '' for none. */
  readonly close: string;
  /** "End of Term", beside the day it comes to, or that the class has no term then. '' otherwise. */
  readonly closeTag: string;
  readonly showsFeedback: boolean;
  readonly peek: WorkPeek;
}

const BUTTONS: Readonly<Record<WorkKind, string>> = {
  recording: LABELS.recordHere,
  photos: LABELS.useCamera,
  files: LABELS.chooseFile,
  writing: LABELS.writeHere,
  link: LABELS.addLink,
};

function peekOf({ classId, draft }: AssessmentForm): WorkPeek {
  const nameOf = (list: readonly { readonly id: string; readonly name: string }[], id: string | null) =>
    list.find(one => one.id === id)?.name ?? '';
  const buttons = peekButtons(draft.work);
  const title = draft.title.trim();
  const students = readStudents(classId, 'lastName');
  const first = chosenOf(students, draft.together)[0] ?? students[0];
  return {
    who: `${first?.name.split(' ')[0] ?? LABELS.yourStudent} Sees`,
    category: nameOf(readCategories(classId), draft.categoryId),
    module: nameOf(readModules(classId), draft.moduleId),
    title: title || LABELS.yourTitle,
    isUntitled: !title,
    due: draft.due ? dueWords(draft.due) : '',
    hint: buttons.length === 1 && buttons[0] === 'photos' ? LABELS.photoEach : '',
    buttons: buttons.map(id => ({ id, name: BUTTONS[id] })),
    hasGroups: draft.work.takes && draft.work.ownGroups !== 'no',
    seenBy: seenByWords(students, draft.together),
  };
}

/** Null in a class that takes no work, and for a quiz, which asks for its answers another way. `isQuizOff`: it has been
    taken off, and goes when the work is saved. */
export function workAskedOf(form: AssessmentForm, isQuizOff: boolean): WorkAskedShown | null {
  const { classId, draft, editing } = form;
  const offer = readWorkOffer(classId);
  if (!offer.isOffered || (editing && !isQuizOff && hasQuiz(classId, editing.id))) return null;
  const { work, due, together } = draft;
  const isRecording = work.takes && work.kinds.includes('recording');
  const isTerm = work.late === 'term';
  const close = isTerm ? termEnd(classId, due) : work.late === 'until' ? work.until : '';
  return {
    takes: work.takes,
    kinds: work.takes ? kindTicks(work, offer).map(tick => ({ ...tick })) : [],
    minutes: isRecording ? minutesWords(work) : '',
    isLeast: work.minutes === null,
    hasEach: isRecording && together.way !== 'individual' && work.minutes !== null,
    isEach: work.isEach,
    hasLate: work.takes && due !== '',
    takesLate: work.takesLate,
    close,
    closeTag: isTerm ? (close ? LABELS.endOfTerm : due ? LABELS.noTerm : '') : '',
    showsFeedback: work.showsFeedback,
    peek: peekOf(form),
  };
}

interface HandoutShown {
  readonly key: string;
  readonly title: string;
  /** "PDF · 3 pages" */
  readonly about: string;
  readonly isLink: boolean;
}

export interface HandoutsShown {
  readonly list: readonly HandoutShown[];
  readonly isReading: boolean;
  /** What was read, or refused. */
  readonly words: string;
  readonly isLinkOpen: boolean;
  readonly address: string;
  readonly linkName: string;
}

let words = '';
export const sayHandouts = (said: string): void => {
  words = said;
};

const shownOf = (handout: Handout): HandoutShown => ({
  key: handout.key,
  title: handout.title,
  about: handoutWords(handout),
  isLink: handout.kind === 'link',
});

/** Null while the class's Student Page is off. */
export function handoutsOf({ classId, draft }: AssessmentForm): HandoutsShown | null {
  if (!offersHandouts(classId)) return null;
  const { list, isReading, link } = draft.handouts;
  return {
    list: list.map(shownOf),
    isReading,
    words,
    isLinkOpen: link !== null,
    address: link?.address ?? '',
    linkName: link?.name ?? '',
  };
}
