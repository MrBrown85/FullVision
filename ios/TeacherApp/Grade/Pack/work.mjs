// What came in for a card (teacher-mobile/grade-photos.ts): the pages, the writing, the recording, a kept file, the
// note, and the card with nothing in.
import { first, shortName, studentOf, takesWork, workDay } from './parts.mjs';

/** The work shown for a student: their own, or on a One per Group piece the whole group's, whoever sent it. */
export function workFor(cid, sid, aid) {
  if (!getStudentWorkGroup(cid, sid, aid)) return getStudentSubmission(cid, sid, aid);
  const subs = getGroupSubmissions(cid, sid, aid);
  if (!subs.length) return null;
  const sent = subs.slice().sort((x, y) => String(x.sent_at || x.created_at).localeCompare(y.sent_at || y.created_at))[0];
  return {
    ...sent,
    group: true,
    on_paper: subs.every(x => x.on_paper),
    note: (subs.find(x => x.note) || {}).note,
    files: getGroupWorkFiles(cid, sid, aid),
  };
}

/** Whether this card shows work at all: not on a piece that takes none, nor a group's card with each member's own. */
const shows = (cid, a, unit) =>
  takesWork(cid, a) && !(unit.view && !(workFor(cid, unit.st.id, a.id) || {}).group);

export const recordingOf = (cid, sid, aid) => RecordingData.of(cid, aid, sid) || null;

function photosText(cid, sub) {
  const n = (sub.files || []).length;
  const text = WritingWork.words(sub, n + (n === 1 ? ' photo' : ' photos'), 0);
  const rec = recordingOf(cid, String(sub.enrollment_id), String(sub.assessment_id));
  if (!rec) return text;
  const head = 'Recording · ' + RecordingOver.length(cid, String(sub.assessment_id), rec);
  return n || sub.writing ? head + ' · ' + text : head;
}

function sentLine(cid, sub) {
  if (sub.on_paper) return 'Handed in on paper';
  const day = workDay(sub.sent_at || sub.created_at);
  if (!sub.group) return 'Sent' + (day ? ' ' + day : '') + ' · ' + photosText(cid, sub);
  const by = sub.sent_by === 'teacher' ? null : studentOf(cid, sub.enrollment_id);
  return [(by ? 'Sent by ' + shortName(by) : 'Added by you') + ' for the group', day].filter(Boolean).join(', ') + ' · ' + photosText(cid, sub);
}

function daysLate(cid, a) {
  const due = a.dueDate || a.due_date;
  const n = due ? Math.round((Date.parse(courseToday(cid)) - Date.parse(String(due).slice(0, 10))) / 86400000) : 0;
  return n > 0 ? n + (n === 1 ? ' Day Late' : ' Days Late') : '';
}

function levelled(cid, a) {
  if (isPointsScored(a) || isCompletionScored(a) || isDibelsScored(a)) return false;
  return a.rubricId ? !!((getRubricById(cid, a.rubricId) || {}).criteria || []).length : scoreTagIds(a, cid).length > 0;
}

/** The card's work; `notIn` when there is none; null when the card shows neither. */
export function workOn(cid, a, unit) {
  if (!shows(cid, a, unit)) return null;
  const sid = unit.st.id;
  const sub = workFor(cid, sid, a.id);
  if (!sub) {
    if (getAssignmentStatus(cid, sid, a.id) === 'EXC') return null;
    const paper = levelled(cid, a) && {
      title: 'Set ' + first(unit.st) + ' To',
      can: !isScoreLocked(cid, sid, a.id),
      levels: levelOrderFor(cid).map(lv => ({ value: lv, title: PROF_LABELS[lv], tone: lv })),
    };
    return { notIn: { add: 'Add Work for ' + first(unit.st), late: daysLate(cid, a), paper: paper || null } };
  }
  const files = sub.files || [];
  const kept = KeptFile.kindOf(sub);
  return {
    id: String(sub.id),
    line: sentLine(cid, sub),
    files: files.map((f, i) => ({
      id: String(f.id),
      label: 'Page ' + (i + 1) + ' of ' + first(unit.st) + '’s work',
      thumb: !!f.thumb_path,
      marks: marksOn(cid, f.id),
    })),
    note: sub.note || '',
    writing: WritingWork.has(sub) ? WritingWork.firstLines(sub, 4) : null,
    recording: !!recordingOf(cid, sid, a.id),
    kept: kept ? keptWords(kept) : null,
  };
}

/** A page's marks; null when it can't be marked up. */
export const marksOn = (cid, fileId) => {
  const page = getPageMarkup(cid, fileId);
  return page && ((page.marks && page.marks.marks) || []);
};

function keptWords(kind) {
  const says = KeptFile.KINDS[kind];
  return { kind, what: says.what, app: says.app, button: says.button };
}

/** Unsubmit is on one student's own work, not a group's. */
export function unsubmitOf(cid, a, unit) {
  const sub = shows(cid, a, unit) && workFor(cid, unit.st.id, a.id);
  if (!sub || sub.group) return null;
  const { title, message } = GraderWork.unsubmitAsk(a, unit.st, sub);
  return { title, message };
}

export const unsubmit = (cid, aid, sid) => GraderWork.deleteWork(cid, sid, aid).then(() => true);

/** Set Logan To: every row with no level takes this one, and the work is kept as handed in on paper. */
let before = null;
export function setFromPaper(cid, aid, sid, level) {
  const was = structuredClone(getScores(cid));
  const done = GraderWork.setToFromPaper(cid, aid, sid, level);
  before = { cid, was, now: structuredClone(getScores(cid)) };
  return done.set ? first(studentOf(cid, sid)) + ' set to ' + PROF_LABELS[level] : '';
}
export function undoFromPaper() {
  if (before) Grader.undo(before.cid, before.was, before.now);
  before = null;
}

/** A page's picture: the whole page, or its thumbnail. */
export async function picture(cid, sid, aid, fileId, which) {
  const sub = workFor(cid, sid, aid);
  const file = ((sub && sub.files) || []).find(f => String(f.id) === fileId);
  const got = file && (await openStudentWorkPage(cid, file, which));
  return (got && got.url) || null;
}
