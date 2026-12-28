// What came in for a card (teacher-mobile/grade-photos.ts): the pages, the writing, the recording, a kept file, the
// note, and the card with nothing in.
import { first, pieceOf, roster, shortName, studentOf, takesWork, workDay } from './parts.mjs';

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

/** { st, view }: a student, or a group drawn from the member its grade comes from. */
function unitFor(cid, a, sid) {
  const units = groupGradingUnits(cid, a, roster(cid)) || [];
  const group = units.find(u => u.linked && u.linked.includes(sid));
  return { st: studentOf(cid, group ? group.source : sid), view: group ? { members: group.members } : null };
}

/** The card's work; `notIn` when there is none; null when the card shows neither. */
export function cardWork(cid, aid, sid) {
  const a = pieceOf(cid, aid);
  const unit = a && unitFor(cid, a, sid);
  if (!unit || !unit.st || !shows(cid, a, unit)) return null;
  const at = unit.st.id;
  const sub = workFor(cid, at, a.id);
  if (!sub) {
    if (getAssignmentStatus(cid, at, a.id) === 'EXC') return null;
    const paper = levelled(cid, a) && {
      title: 'Set ' + first(unit.st) + ' To',
      can: !isScoreLocked(cid, at, a.id),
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
    recording: !!recordingOf(cid, at, a.id),
    kept: kept ? keptWords(kept) : null,
  };
}

/** A page's marks; null when it can't be marked up. */
const marksOn = (cid, fileId) => {
  const page = getPageMarkup(cid, fileId);
  return page && ((page.marks && page.marks.marks) || []);
};

function keptWords(kind) {
  const says = KeptFile.KINDS[kind];
  return { kind, what: says.what, app: says.app, button: says.button };
}
