/**
 * The contract between the recording and group screens and their data seams: every field and every refusal
 * code the screens read (docs/plans/audio-submissions-plan.md, "The seam" and "The teams seam"; s/rec-shape.js,
 * shared/data-recordings-shape.js). tests/rec-contract.test.js runs it against the Demo halves; a live half's
 * tests run the same checks against what it answers, so both halves are held to one shape.
 */
import { expect } from 'vitest';

const ISO = /^\d{4}-\d{2}-\d{2}T/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nullOr = (v, check) => (v === null ? true : check(v));
const str = v => typeof v === 'string';
const num = v => typeof v === 'number' && Number.isFinite(v);

/** A failing field is named, so a broken shape reads as "recording.parts[2].state". */
function want(where, ok) {
  expect(ok ? '' : where).toBe('');
}

export function checkPart(p, where = 'part', { teacher = false } = {}) {
  want(where + '.id', str(p.id) && p.id.length > 0 && !p.id.includes('~'));
  want(where + '.name', str(p.name));
  want(where + '.by', str(p.by));
  want(where + '.speakers', Array.isArray(p.speakers) && p.speakers.every(str));
  want(where + '.ms', num(p.ms) && p.ms >= 0);
  want(where + '.keep', Array.isArray(p.keep) && p.keep.every(r => Array.isArray(r) && r.length === 2));
  want(where + '.peaks', Array.isArray(p.peaks) && p.peaks.length <= 400 && p.peaks.every(num));
  want(where + '.mime', str(p.mime));
  want(where + '.at', str(p.at));
  want(where + '.state', teacher ? p.state === 'ready' : p.state === 'ready' || p.state === 'uploading');
  want(where + '.isNew', p.isNew === undefined || typeof p.isNew === 'boolean');
}

export function checkMember(m, where = 'member') {
  want(where + '.id', str(m.id) && m.id.length > 0);
  want(where + '.name', str(m.name));
  want(where + '.initials', str(m.initials));
}

/** A Recording as RecData.load (student) answers it. */
export function checkStudentRecording(r) {
  const STATUS = ['none', 'draft', 'sent', 'returned', 'revise'];
  want('assessmentId', str(r.assessmentId) && r.assessmentId.length > 0);
  want('title', str(r.title));
  want('window', ['open', 'late', 'closed'].includes(r.window));
  want('closesOn', r.closesOn === null || (r.window === 'closed' && DAY.test(r.closesOn)));
  r.parts.forEach((p, i) => checkPart(p, 'parts[' + i + ']'));
  r.members.forEach((m, i) => checkMember(m, 'members[' + i + ']'));
  want('me', str(r.me));
  want('status', STATUS.includes(r.status));
  want(
    'sentAt',
    nullOr(r.sentAt, v => ISO.test(v)),
  );
  want('sentBy', nullOr(r.sentBy, str));
  want(
    'link',
    nullOr(r.link, l => str(l.url) && /^https?:\/\//.test(l.url)),
  );
  want(
    'transcript',
    nullOr(r.transcript, t => Array.isArray(t.lines)),
  );
  want('targetMs', nullOr(r.targetMs, num));
  want('targetPer', r.targetPer === 'all' || r.targetPer === 'each');
  want('canUnsend', typeof r.canUnsend === 'boolean');
  want('lastDevice', r.lastDevice === null || r.lastDevice === 'phone' || r.lastDevice === 'computer');
  if (r.status === 'revise') {
    want('revise', !!r.revise && str(r.revise.fix) && (r.revise.sendBy === '' || DAY.test(r.revise.sendBy)));
    want(
      'revise.returnedAt',
      nullOr(r.revise.returnedAt, v => ISO.test(v)),
    );
  } else want('revise', r.revise === null);
  // The names an older shape used: the screens read revise, so these must be gone.
  want('reviseBy (old)', !('reviseBy' in r) && !('whatToFix' in r));
}

/** A row of RecData.list. */
export function checkStudentRow(x) {
  want('row.assessmentId', str(x.assessmentId) && x.assessmentId.length > 0);
  want('row.title', str(x.title));
  want('row.window', ['open', 'late', 'closed'].includes(x.window));
  checkSettings(x.settings, 'row.settings');
  const s = x.summary;
  want('row.summary.status', ['none', 'draft', 'sent', 'returned', 'revise'].includes(s.status));
  want('row.summary.parts', num(s.parts));
  want('row.summary.ms', num(s.ms));
  want('row.summary.lastAt', nullOr(s.lastAt, str));
  want('row.summary.newFromPartner', num(s.newFromPartner));
}

export function checkSettings(s, where = 'settings') {
  want(where + '.takesRecording', typeof s.takesRecording === 'boolean');
  want(where + '.minutes', nullOr(s.minutes, num));
  want(where + '.per', s.per === 'all' || s.per === 'each');
  want(where + '.takesLink', typeof s.takesLink === 'boolean');
  want(where + '.selfGroups', ['no', 'yes', 'ok'].includes(s.selfGroups));
  want(where + '.groupMax', nullOr(s.groupMax, num));
}

/** RecData.feedback's answer. */
export function checkFeedback(f) {
  f.comments.forEach((c, i) => {
    const w = 'comments[' + i + ']';
    want(w + '.id', str(c.id));
    want(w + '.at', num(c.at));
    want(w + '.crit', nullOr(c.crit, str));
    want(w + '.text', str(c.text));
    want(w + '.mark', typeof c.mark === 'boolean');
  });
  f.criteria.forEach((c, i) => {
    want('criteria[' + i + ']', str(c.id) && str(c.name) && num(c.level));
  });
}

/** A Recording as RecordingData.of (teacher) answers it. */
export function checkTeacherRecording(r) {
  want('assessmentId', str(r.assessmentId) && r.assessmentId.length > 0);
  r.parts.forEach((p, i) => checkPart(p, 'parts[' + i + ']', { teacher: true }));
  want('members', Array.isArray(r.members) && r.members.length > 0);
  r.members.forEach((m, i) => checkMember(m, 'members[' + i + ']'));
  const ids = r.members.map(m => m.id);
  r.parts.forEach((p, i) => want('parts[' + i + '].by is a member', ids.includes(p.by)));
  want('me', str(r.me) && r.me.length > 0);
  want('status', ['sent', 'returned', 'revise'].includes(r.status));
  want(
    'sentAt',
    nullOr(r.sentAt, v => ISO.test(v)),
  );
  want(
    'link',
    nullOr(r.link, l => str(l.url)),
  );
  want('parts or link', r.parts.length > 0 || !!r.link);
  want(
    'transcript',
    nullOr(r.transcript, t => Array.isArray(t.lines)),
  );
  want('targetPer', r.targetPer === 'all' || r.targetPer === 'each');
  want('version', r.version === undefined || num(r.version));
  want('first', r.first === undefined || nullOr(r.first, f => Array.isArray(f.parts)));
}

/** RecordingData.comments' answer. */
export function checkTeacherComments(list) {
  list.forEach((c, i) => {
    want('comments[' + i + ']', str(c.id) && num(c.at) && nullOr(c.crit, str) && str(c.text));
  });
}

/** TeamData.get's answer (student). */
export function checkTeamState(t) {
  want('team.state', ['none', 'asking', 'ok', 'no'].includes(t.state));
  want('team.code', nullOr(t.code, str));
  want('team.canStart', typeof t.canStart === 'boolean');
  want('team.needsOk', typeof t.needsOk === 'boolean');
  want('team.max', nullOr(t.max, num));
  want('team.byTeacher', typeof t.byTeacher === 'boolean');
  want('team.alreadySent', typeof t.alreadySent === 'boolean');
  t.members.forEach((m, i) => {
    checkMember(m, 'team.members[' + i + ']');
    want('team.members[' + i + '].joinedAt', nullOr(m.joinedAt, str));
    want('team.members[' + i + '].isMe', typeof m.isMe === 'boolean');
    want('team.members[' + i + '].startedIt', typeof m.startedIt === 'boolean');
  });
}

/** One piece of TeamRequests.asking (teacher). */
export function checkTeamAsking(piece) {
  want('asking.assessmentId', str(piece.assessmentId));
  want('asking.title', str(piece.title));
  piece.groups.forEach((g, i) => {
    const w = 'asking.groups[' + i + ']';
    want(w + '.id', str(g.id));
    want(w + '.code', str(g.code));
    want(w + '.askedAt', str(g.askedAt) && g.askedAt.length > 0);
    want(w + '.startedBy', str(g.startedBy));
    want(w + '.added', num(g.added.photos) && typeof g.added.writing === 'boolean' && num(g.added.parts));
    g.members.forEach((m, j) => checkMember(m, w + '.members[' + j + ']'));
  });
}
