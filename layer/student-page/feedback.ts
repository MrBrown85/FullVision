// What came back with a student's work: the marks on it, and what they were asked to do again, as the server's `feedback`
// route sends them (database/functions/student-marks.sql). All of it is hidden while the work is taken back, and the marks
// while they are Missing or Excused. What the student said of it is theirs, and not here.
import type { Json } from '../change.ts';
import { copyIn } from '../revision.ts';
import type { AssessmentId } from '../ids.ts';
import type { Listed, Parts, Whose } from './listed.ts';
import { PageOf } from './listed.ts';
import { gradeShown, rubricOf } from './grade.ts';

type Reply = Readonly<Record<string, Json>>;
type Given = ReturnType<Parts['markups']['given']>[number];

/** The given marks on pages. Not those on the work of a mate who is Missing or Excused, which isn't the group's. */
function marksSeen(page: PageOf, { id: work, showsMarkup }: Listed): readonly Given[] {
  const { parts, classId, student } = page;
  if (!showsMarkup || page.mark(work).returned.takenBackAt || page.isWithheld(work)) return [];
  const pages = new Set(parts.things.list(classId, 'file').map(({ id }) => id));
  return page
    .mates(work)
    .filter(mate => mate === student || !page.isWithheld(work, mate))
    .flatMap(mate => parts.markups.given(classId, work, mate))
    .filter(({ file }) => file && pages.has(file));
}

interface Drawn {
  readonly id: string;
  readonly put: Reply;
}
/** Page by page, for the piece the student has open: each as it is drawn, in the order they were made. */
export function markupOn(parts: Parts, whose: Whose, id: AssessmentId): ReadonlyMap<string, readonly Drawn[]> {
  const page = PageOf.open(parts, whose);
  const work = page?.work.find(each => each.id === id);
  const marks = page && work ? marksSeen(page, work) : [];
  const inOrder = marks
    .map(({ id: mark, file = '', put: { place, ...put } }) => ({ id: mark, file, put, place: Number(place) }))
    .sort((one, other) => one.place - other.place);
  return new Map(inOrder.map(({ file }) => [file, inOrder.filter(each => each.file === file)]));
}

function marksReply(page: PageOf, work: Listed): Reply | null {
  const marks = marksSeen(page, work);
  if (!marks.length) return null;
  const newest = page.mates(work.id).flatMap(mate => page.sent(work.id, mate).slice(0, 1));
  const pages = newest.flatMap(({ files }) => files.filter(({ kind, arrivedAt }) => kind === 'page' && arrivedAt));
  return {
    pages: new Set(marks.map(({ file }) => file)).size,
    work_pages: pages.length,
    notes: marks.filter(({ put }) => put['type'] === 'note').length,
  };
}

function revisionReply(page: PageOf, work: Listed): Reply | null {
  const { parts, classId, student } = page;
  const { returned } = page.mark(work.id);
  const asked = parts.returns.revisionOf(classId, { student, work: work.id });
  if (!asked || returned.takenBackAt) return null;
  const sent = page.sent(work.id);
  const first = sent.find(({ version }) => version === asked.version);
  const again = sent.find(({ version }) => version > asked.version);
  const rubric = rubricOf(page, work);
  const rowOf = (key: string): string => rubric?.rows.find(({ origin }) => origin === key)?.id ?? key;
  return {
    state: asked.state,
    what_to_fix: asked.whatToFix,
    revise_by: asked.reviseBy,
    criterion_ids: asked.criteria.map(rowOf),
    keep_grade: true,
    grade_hidden: false,
    first_version: asked.version,
    first_sent_at: first?.at ?? null,
    first_grade: page.isWithheld(work.id) ? null : gradeShown(work, rubric, copyIn(asked)),
    revision_version: again?.version ?? null,
    revision_sent_at: again?.at ?? null,
    revision_note: (again?.isByStudent && again.note) || null,
    revision_late: again?.isLate ?? null,
  };
}

/** Null: the class is not here. */
export function feedbackReply(parts: Parts, whose: Whose): Reply | null {
  const page = PageOf.open(parts, whose);
  if (!page) return null;
  const assessments = page.work.flatMap(work => {
    const [marks, revision] = [marksReply(page, work), revisionReply(page, work)];
    return marks || revision ? [{ id: work.id, marks, revision }] : [];
  });
  return { ok: true, v: 1, reflect_on_feedback: page.course.reflect, assessments };
}
