// The work a teacher reads and marks: a page's marks (teacher-mobile/markup.ts), the writing and its comments
// (grade-writing.ts, grade-writing-comments.ts), a recording (grade-audio.ts) and a file kept as it is (grade-kept.ts).
import { bank, rubricOf } from './levels.mjs';
import { first, pieceOf, studentOf } from './parts.mjs';
import { recordingOf, workFor } from './work.mjs';

const byId = (cid, sid, aid, fileId) => ((workFor(cid, sid, aid) || {}).files || []).find(f => String(f.id) === fileId);

/* ── Pictures ── */

const held = new Map();
/** A page's address, the whole page or its thumbnail, or null. `letGo` once the screen has read it. */
export async function picture(cid, aid, sid, fileId, which) {
  const got = await openStudentWorkPage(cid, byId(cid, sid, aid, fileId), which);
  if (got) held.set(got.url, got.release);
  return got ? got.url : null;
}
export function letGo(cid, url) {
  const release = held.get(url);
  held.delete(url);
  if (release) release();
}

/* ── Mark Up ── */

/** A page's marks as they are now, { marks, rev }, and who sees them. Signed in, read again from the server first. */
export async function pageMarks(cid, aid, sid, fileId, reread) {
  if (reread && studentWorkLive(cid)) await Promise.resolve(loadAssessmentMarkup(cid, aid)).catch(() => {});
  const page = getPageMarkup(cid, fileId);
  return page && { marks: (page.marks && page.marks.marks) || [], rev: page.rev || 0, sees: seesLine(cid, aid, sid) };
}

function seesLine(cid, aid, sid) {
  const name = first(studentOf(cid, sid));
  if ((getAssessmentStudentWork(cid, aid) || {}).students_see_markup === false) return name + ' won’t see these marks.';
  const holds = GradeState.holds(getReturnSettings(cid));
  return name + ' sees these ' + (holds ? 'when you return the work.' : 'once you tap Done.');
}

/** The page's whole set of marks saved. Answers what to say when they were not, or ''. */
export async function savePageMarks(cid, fileId, marks, rev) {
  const res = await Promise.resolve(saveMarkup(cid, fileId, { v: 1, marks }, rev, crypto.randomUUID())).catch(() => null);
  if (res && (res.result === 'saved' || res.result === 'queued')) return '';
  return res && res.result === 'changed'
    ? 'These marks were changed somewhere else. The newest are shown.'
    : 'These marks couldn’t be saved. Try again.';
}

/* ── Writing ── */

/** A student's writing and the comments on it, each with the words it is on; null when it can't be had. */
export async function writing(cid, aid, sid) {
  const sub = workFor(cid, sid, aid);
  const got = sub && (await WritingWork.load(cid, sub));
  if (!got) return null;
  const kept = await getWritingComments(cid, sub);
  const plain = WritingModel.plainText(got.body);
  return {
    body: got.body,
    plain,
    comments: ((kept && kept.comments) || []).slice().sort(byPlace),
    rev: (kept && kept.rev) || 0,
  };
}
const byPlace = (x, y) => x.start - y.start || x.end - y.end;

/** One comment added, changed, or with no words taken away; the rest of the list goes with it. */
export async function saveWritingComment(cid, aid, sid, comment, rev) {
  const sub = workFor(cid, sid, aid);
  const got = await WritingWork.load(cid, sub);
  const was = ((await getWritingComments(cid, sub)) || {}).comments || [];
  const text = comment.text.trim().slice(0, 1000);
  const id = comment.id || 'c' + crypto.randomUUID().slice(0, 12);
  const list = was.filter(c => c.id !== comment.id);
  if (text) list.push({ id, start: comment.start, end: comment.end, text });
  list.sort(byPlace);
  await saveWritingComments(cid, sub, list, rev, crypto.randomUUID(), WritingModel.charCount(got.body));
}

/** Every comment the piece's rubric keeps, its criteria's and the overall ones. */
export function wholeBank(cid, aid, sid) {
  const rubric = rubricOf(cid, pieceOf(cid, aid));
  if (!rubric) return [];
  return [...(rubric.criteria || []).flatMap(c => bank(cid, aid, sid, c.id)), ...bank(cid, aid, sid, null)];
}

/* ── A recording ── */

const BARS = 60;

/** The recording as its player shows it. */
export function recording(cid, aid, sid) {
  const rec = recordingOf(cid, sid, aid);
  if (!rec) return null;
  const total = RecordingModel.total(rec.parts);
  const a = pieceOf(cid, aid);
  const rows = ((rubricOf(cid, a) || {}).criteria || []).map(c => ({ id: c.id, name: c.name || 'Criterion' }));
  const tags = rows.length
    ? rows
    : rubricCompetencyRowKeys(cid, a).map(t => ({ id: t, name: (getTagById(cid, t) || {}).label || t }));
  const names = Object.fromEntries(tags.map(t => [t.id, t.name]));
  return {
    total,
    length: RecordingOver.words(total, RecordingOver.limit(cid, aid, rec)),
    // Each stretch kept, as it plays: a part can keep more than one.
    stretches: RecordingModel.segments(rec.parts).map(s => ({ part: s.part.id, from: s.from, to: s.to })),
    parts: MGradeAudioModel.partRows(rec, -1).map(r => ({
      id: r.id,
      title: r.title,
      line: r.line,
      at: RecordingModel.offsetOf(rec.parts, r.id),
    })),
    peaks: MGradeAudioModel.peaksOf(rec.parts, BARS),
    about: tags,
    comments: (RecordingData.comments(cid, aid, sid) || [])
      .slice()
      .sort((x, y) => x.at - y.at)
      .map(c => ({ ...c, time: RecordingModel.fmt(c.at), label: MGradeAudioModel.pinLabel(c, names) })),
  };
}

/** A part's sound, as an address the app can read. */
export async function recordedPart(cid, aid, sid, partId) {
  const part = recordingOf(cid, sid, aid).parts.find(p => p.id === partId);
  const got = await RecordingData.openPart(cid, part);
  held.set(got.url, got.release);
  return got.url;
}

/** A moment: its time, what Hear Again plays, and where it is. */
export function moment(cid, aid, sid, at) {
  const rec = recordingOf(cid, sid, aid);
  const ms = MGradeAudioModel.clamp(at, 0, RecordingModel.total(rec.parts));
  return {
    at: ms,
    time: RecordingModel.fmt(ms),
    ...MGradeAudioModel.windowOf(ms),
    window: MGradeAudioModel.windowText(ms),
    where: MGradeAudioModel.whereText(rec, ms),
  };
}

/** One comment on a moment added, changed, or with no words taken away. */
export async function saveMoment(cid, aid, sid, c) {
  const text = c.text.trim().slice(0, 1000);
  const list = (RecordingData.comments(cid, aid, sid) || []).filter(x => x.id !== c.id);
  if (text) list.push({ id: c.id || 'rc' + crypto.randomUUID().slice(0, 12), at: c.at, crit: c.crit || null, text });
  list.sort((x, y) => x.at - y.at);
  // A save that fails is held and tried again by the data layer, and shows on the sync dot.
  await Promise.resolve(RecordingData.saveComments(cid, aid, sid, list)).catch(() => {});
}

/* ── A file kept as it is ── */

export async function keptFile(cid, aid, sid) {
  const sub = workFor(cid, sid, aid);
  const got = await KeptFile.link(cid, String(sub.id), KeptFile.kindOf(sub));
  return got && { url: got.url, name: got.name };
}

/* ── App Icon Count ── */

/** To Grade over every class on the phone, or null before any has loaded. */
export const iconCount = _cid => AppBadgeTeacher.toGrade();
