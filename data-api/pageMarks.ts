// The teacher's marks on the pages of a student's work: read and saved a page at a time, each page's whole. They lie over
// the photo, which never changes, and the student has them once they are returned (shared/data-markup.ts).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, MarkId, PageId } from './ids.ts';
import { toMarkId } from './ids.ts';
import './layer.ts';
import { loadAssessmentMarkup } from '../shared/data-feedback-live.ts';
import { getPageMarkup, saveMarkup } from '../shared/data-markup.ts';
import { getAssessmentStudentWork, studentWorkLive } from '../shared/data-student-work.ts';
import { MarkupDraw } from '../shared/markup-draw.ts';
import { MarkupSnap } from '../shared/markup-snap.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { holdsGrades } from './waiting.ts';

/** A place on the page, across and down from its top left, each from 0 to 1. */
export interface PagePoint {
  readonly x: number;
  readonly y: number;
}

export type Ink = 'red' | 'green' | 'blue';
export const INKS: Readonly<Record<Ink, string>> = MarkupDraw.COLORS;

/** A line drawn by hand. `width` is a share of the page's. */
export interface InkLine {
  readonly id: MarkId;
  readonly type: 'pen' | 'highlight';
  readonly color: Ink;
  readonly width: number;
  readonly points: readonly PagePoint[];
}

interface PageSign {
  readonly id: MarkId;
  readonly type: 'tick' | 'cross';
  readonly color: Ink;
  readonly at: PagePoint;
}

export interface PageNote {
  readonly id: MarkId;
  readonly type: 'note';
  readonly text: string;
  readonly at: PagePoint;
}

export type PageMark = InkLine | PageSign | PageNote;

export const LONGEST_NOTE = 500;

const NO_MARKS: readonly PageMark[] = [];
const within = (value: unknown, least: number, most: number) =>
  Math.min(most, Math.max(least, numberOf(value) ?? least));
const pointOf = (x: unknown, y: unknown): PagePoint => ({ x: within(x, 0, 1), y: within(y, 0, 1) });
const inkOf = (value: unknown): Ink => (value === 'green' || value === 'blue' ? value : 'red');

/** `place`: where it is among the page's, for one kept with no name of its own. */
function markOf(stored: unknown, place: number): readonly PageMark[] {
  const { id: name, type, color, width, points, x, y, text } = fieldsOf(stored);
  const id = toMarkId(textOf(name) || `mark ${place}`);
  if (type === 'pen' || type === 'highlight') {
    const line = listOf(points).map(each => pointOf(listOf(each)[0], listOf(each)[1]));
    return line.length ? [{ id, type, color: inkOf(color), width: within(width, 0.001, 0.08), points: line }] : [];
  }
  if (type === 'tick' || type === 'cross') return [{ id, type, color: inkOf(color), at: pointOf(x, y) }];
  return type === 'note' ? [{ id, type, text: textOf(text), at: pointOf(x, y) }] : [];
}

const marksOf = (page: unknown): readonly PageMark[] => listOf(fieldsOf(page)['marks']).flatMap(markOf);

/** As they are stored, for every screen that draws them. */
function stored(mark: PageMark) {
  if ('points' in mark) return { ...mark, points: mark.points.map(({ x, y }) => [x, y]) };
  const { at, ...rest } = mark;
  return { ...rest, ...at };
}

export const readPageMarks = kept((classId: ClassId, pageId: PageId): readonly PageMark[] => {
  const page = getPageMarkup(classId, pageId);
  return page ? marksOf(page.marks) : NO_MARKS;
});

/** Whether the class keeps marks at all. */
export const keepsMarks = kept(
  (classId: ClassId): boolean => may(classId, 'edit') && Boolean(inDemoMode() || studentWorkLive(classId)),
);

/** never: Students See Your Mark Up is off for this piece. now: as each is made. */
export const readWhoSees = kept((classId: ClassId, assessmentId: AssessmentId): 'never' | 'onReturn' | 'now' => {
  const { students_see_markup: sees } = fieldsOf(getAssessmentStudentWork(classId, assessmentId));
  return sees === false ? 'never' : holdsGrades(classId) ? 'onReturn' : 'now';
});

/** The marks as the server has them now: another device may have made some. Answers whether it was asked and said. */
export const loadMarks = async (classId: ClassId, assessmentId: AssessmentId): Promise<boolean> =>
  !inDemoMode() && Boolean(studentWorkLive(classId)) && Boolean(await loadAssessmentMarkup(classId, assessmentId));

/** What became of a save. changed: another device saved first, and `marks` are its. gone: the page isn't handed in any
    more. off: this class keeps none. skipped: made on top of marks that another device's replaced. */
export interface MarksSaved {
  readonly result: 'saved' | 'changed' | 'gone' | 'off' | 'failed' | 'skipped';
  readonly marks: readonly PageMark[];
}

/** One page being marked. */
export interface MarkedPage {
  readonly marks: readonly PageMark[];
  readonly save: (marks: readonly PageMark[]) => Promise<MarksSaved>;
}

const RESULTS = { saved: 'saved', changed: 'changed', not_found: 'gone', not_available: 'off' } as const;

/** Opens a page to be marked. Its saves go one at a time, each on top of the one before. When another device saved first,
    those still waiting are dropped: they were made on top of marks that are gone. */
export function openPage(classId: ClassId, pageId: PageId): MarkedPage {
  const page = getPageMarkup(classId, pageId);
  let [rev, turn, waiting, last] = [page?.rev ?? 0, 0, 0, Promise.resolve()];
  const send = async (marks: readonly PageMark[], own: number): Promise<MarksSaved> => {
    if (own !== turn) return { result: 'skipped', marks: NO_MARKS };
    if (!may(classId, 'edit')) return { result: 'failed', marks: NO_MARKS };
    const whole = { v: 1, marks: marks.map(stored) };
    const answer = fieldsOf(await saveMarkup(classId, pageId, whole, rev, crypto.randomUUID()));
    noteChoice();
    const result = Object.entries(RESULTS).find(([name]) => name === answer['result'])?.[1] ?? 'failed';
    if (result === 'saved' || result === 'changed') rev = numberOf(answer['rev']) ?? rev;
    if (result === 'changed') turn += 1;
    return { result, marks: result === 'changed' ? marksOf(answer['marks']) : NO_MARKS };
  };
  return {
    marks: page ? marksOf(page.marks) : NO_MARKS,
    save: marks => {
      const own = turn;
      // At once with none before it: the page can be on its way out, or a Return come next.
      const sent = waiting ? last.then(() => send(marks, own)) : send(marks, own);
      waiting += 1;
      const done = () => {
        waiting -= 1;
      };
      last = sent.then(done, done);
      return sent;
    },
  };
}

/** Reads the writing on a page, for a highlight to settle on. */
export const readLines = (picture: HTMLImageElement): void => MarkupSnap.warm(picture);

/** A highlight along a line of writing takes its place, tilt and height. Any other stays as it was drawn. */
export function settled(line: InkLine, picture: HTMLImageElement): InkLine {
  const drawn = { ...line, points: line.points.map(({ x, y }) => [x, y]) };
  MarkupSnap.settle(drawn, picture);
  return { ...line, width: drawn.width, points: drawn.points.map(([x, y]) => pointOf(x, y)) };
}
