// What an address may ask of each page. A route reads its address through one of these before its page is drawn
// (routes.tsx), so a page has checked values. What isn't valid, or isn't there, is undefined.
import { oneOf, textOf } from '../data-api/check.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toAssessmentId, toClassId, toStudentId } from '../data-api/ids.ts';

/** An address's words, before they are checked. */
type Asks = Readonly<Record<string, unknown>>;

/** With all it may leave out, for whoever writes a link. */
const link =
  <T extends object>(read: (asks: Asks) => T): ((asks: Asks) => Partial<T>) =>
  asks =>
    read(asks);

const text = (value: unknown): string | undefined => textOf(value) || undefined;

function id<T>(value: unknown, to: (value: string) => T): T | undefined {
  const written = textOf(value);
  return written ? to(written) : undefined;
}

/** The class is `course` in every link FullVision writes now. `class` is an older spelling, in links already saved or
    sent. Today's Class Settings has both: there `class` is the one to show, and `course` was the one open. */
const classIn = (asks: Asks): { course: ClassId | undefined; class: undefined } => ({
  course: id(asks['class'], toClassId) ?? id(asks['course'], toClassId),
  class: undefined,
});

export const noLink = link(() => ({}));

export const dashboardLink = link(asks => ({ ...classIn(asks), manage: text(asks['manage']) }));

/** With `open`, `wall` has its Work Wall open, and `groups` the groups asking on it. `print` is the work whose print box
    is open, and `edit` one to change, as today's pages write it. */
export const assignmentsLink = link(asks => ({
  ...classIn(asks),
  open: id(asks['open'], toAssessmentId),
  show: oneOf(asks['show'], ['tograde', 'submitted', 'notin', 'toreturn']) ?? undefined,
  student: id(asks['student'], toStudentId),
  print: id(asks['print'], toAssessmentId),
  edit: id(asks['edit'], toAssessmentId),
  wall: text(asks['wall']),
  groups: text(asks['groups']),
}));

export const bulletinsLink = link(asks => ({
  ...classIn(asks),
  write: text(asks['write']),
  open: text(asks['open']),
  seen: text(asks['seen']),
}));

export const observationsLink = link(asks => ({
  ...classIn(asks),
  student: id(asks['student'], toStudentId),
  ob: text(asks['ob']),
}));

/** `students` and `assessments` are ids with commas between. */
export const gradebookLink = link(asks => ({
  ...classIn(asks),
  students: text(asks['students']),
  assessments: text(asks['assessments']),
  section: text(asks['section']),
}));

/** `tab` may be one of today's names for it, which the page's own rules know. */
export const studentLink = link(asks => ({
  ...classIn(asks),
  id: id(asks['id'], toStudentId),
  tab: text(asks['tab']),
  ob: text(asks['ob']),
}));

export const reportsLink = link(asks => ({
  ...classIn(asks),
  tab: oneOf(asks['tab'], ['questionnaire', 'progress']) ?? undefined,
  student: id(asks['student'], toStudentId),
}));

/** The class it is for, `edit` to change one of its own (with `copy`, to copy it to another class), and for a new one what
    it starts with: competencies by their ids with commas between, days as YYYY-MM-DD, a rubric of the class's by its id,
    and `quiz` for a quiz. */
export const newAssessmentLink = link(asks => ({
  ...classIn(asks),
  edit: id(asks['edit'], toAssessmentId),
  competencies: text(asks['competencies']),
  assigned: text(asks['assigned']),
  due: text(asks['due']),
  rubric: text(asks['rubric']),
  quiz: text(asks['quiz']),
  copy: text(asks['copy']),
}));

export const quizzesLink = link(asks => ({
  ...classIn(asks),
  open: id(asks['open'], toAssessmentId),
  view: text(asks['view']),
  student: id(asks['student'], toStudentId),
  question: text(asks['question']),
  changed: text(asks['changed']),
  show: text(asks['show']),
}));

export const addWorkLink = link(asks => ({ ...classIn(asks), assessment: id(asks['assessment'], toAssessmentId) }));

/** `manage` is the tab, or `new` for New Class with the `step` it is at. */
export const classSettingsLink = link(asks => ({
  ...classIn(asks),
  manage: text(asks['manage']),
  step: oneOf(asks['step'], ['2']) ?? undefined,
}));

export const signInLink = link(asks => ({
  demo: text(asks['demo']),
  reset: text(asks['reset']),
  signin: text(asks['signin']),
  confirmed: text(asks['confirmed']),
}));

/** An address's words as they are written: every one is text. */
export const parseAsks = (search: string): Record<string, string> => Object.fromEntries(new URLSearchParams(search));

export function writeAsks(asks: Asks): string {
  const written = Object.entries(asks).flatMap(([name, value]) =>
    value === undefined || value === null ? [] : [[name, textOf(value)]],
  );
  return written.length > 0 ? `?${new URLSearchParams(written).toString()}` : '';
}
