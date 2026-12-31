// @ts-check
/* grade-work-in.ts — what is in for a student on a piece, as the phone counts it, lists it and says it. Whose work is
   shown, the counts and the days are the door's (data-api/studentWork.ts, returns.ts, waiting.ts), so the phone gives the
   numbers the other screens do. A student is in one state on a piece: to grade (work is in and grading has not started),
   to return, returned, or not in (nothing in, no grade, and not Excused). A pair or group still graded together is one
   piece to grade. In a class that takes no work every count is 0 and every list is empty. */

import { type Assessment, readAssessments } from '../data-api/assessments.ts';
import { toAssessmentId, toClassId, toStudentId } from '../data-api/ids.ts';
import { readMark } from '../data-api/marks.ts';
import { takesSentWork } from '../data-api/recentWork.ts';
import { readReturnLists } from '../data-api/returns.ts';
import { type HandIn, readStudentWork, type StudentWork } from '../data-api/studentWork.ts';
import { takesWork } from '../data-api/waiting.ts';
import { MGradeAudio } from './grade-audio.ts';
import { _classToGrade, _listsWork, _notIn, _sentToGrade } from './grade-list-filters.ts';
import { cellOf, studentAt } from './grade-shared.ts';

/** A piece or a student by its id, which is all that is asked of one. */
export type ById = { id?: string } | null | undefined;

/** The class's students send work. */
export const on = (cid: string) => takesSentWork(toClassId(cid));

/** The piece takes work. */
export const takes = (cid: string, a: ById) => !!a?.id && takesWork(toClassId(cid), toAssessmentId(a.id));

export const workAt = (cid: string, sid: string, aid: string): StudentWork | null =>
  readStudentWork(toClassId(cid), toStudentId(sid), toAssessmentId(aid));

/* ── What the card shows ────────────────────────────────────── */

/** What is in, as the files that draw the writing, the recording and a kept file are handed it: whose it is and on what.
    A group's names nobody itself: each member's own part does. */
function givenOf({ writings, files, pages }: HandIn, cid: string, sid: string, aid: string, isTogether: boolean) {
  const mine = { assessment_id: aid, enrollment_id: sid };
  const wrote = writings.map(({ id, studentId }): PhoneWorkAnswer => ({
    ...mine,
    id,
    enrollment_id: studentId,
    writing: { chars: 1 },
  }));
  const kept = files.map((file): PhoneWorkAnswer => ({ ...mine, id: file.id, keptFile: file }));
  const parts = [...wrote, ...kept];
  const given: PhoneWorkAnswer = isTogether
    ? { group: true, id: parts.map(({ id }) => id).join('|'), parts }
    : { ...mine, id: '', ...kept[0], ...wrote[0] };
  return { ...given, files: pages.map(({ id }) => ({ id })) };
}

/** The work in for `sid` on `aid`: on a One per Group piece the group's, whoever sent it. Null with nothing in. */
export function work(cid: string, sid: string, aid: string): PhoneWorkAnswer | null {
  const at = workAt(cid, sid, aid);
  return at?.sent ? givenOf(at.sent, cid, sid, aid, at.isTogether) : null;
}

/** The work on a card. Null where the card shows none: the piece takes none, or it is a group's that each hands in for
    themselves. `sent` is null with nothing in. */
export function shownOn(cid: string, a: ById, st: ById, unit: PhoneGradeUnit | null | undefined): StudentWork | null {
  if (!st?.id || !a?.id || !takes(cid, a)) return null;
  const at = workAt(cid, st.id, a.id);
  return at && unit?.view && !(at.isTogether && at.sent) ? null : at;
}

/* ── The counts ─────────────────────────────────────────────── */

/** The students whose work waits to be graded, by last name: each of a group. */
export const toGrade = (cid: string, a: ById): readonly string[] =>
  a?.id && takes(cid, a) ? (readReturnLists(toClassId(cid), toAssessmentId(a.id))?.toGrade ?? []) : [];
/** How many pieces of work wait: a pair or group graded together is one. */
export const toGradeCount = (cid: string, a: ById) => (a?.id ? _sentToGrade(toClassId(cid), toAssessmentId(a.id)) : 0);
/** The students with nothing in, by last name. */
export const notIn = (cid: string, a: ById): readonly string[] =>
  a?.id ? _notIn(toClassId(cid), toAssessmentId(a.id)) : [];
/** The work waiting in the class: the Grade tab's badge and its To Grade count. */
export const classToGrade = (cid: string) => (_listsWork(toClassId(cid)) ? _classToGrade(toClassId(cid)) : 0);

/** The pieces `sid` has to grade, then the ones not in, newest first. */
export function studentList(cid: string, sid: string): { a: Assessment; kind: 'grade' | 'notin' }[] {
  if (!on(cid)) return [];
  const all = [...readAssessments(toClassId(cid))].sort((x, y) => y.assigned.localeCompare(x.assigned));
  const grade = all.filter(a => toGrade(cid, a).includes(sid));
  const missing = all.filter(a => notIn(cid, a).includes(sid));
  return [...grade.map(a => ({ a, kind: 'grade' as const })), ...missing.map(a => ({ a, kind: 'notin' as const }))];
}

/* ── Words ──────────────────────────────────────────────────── */

/** "2 photos", "Writing · 1 photo", "Recording · 8:57", "Link". */
function whatText(sent: HandIn, given: PhoneWorkAnswer) {
  const n = sent.pages.length;
  const parts = [...(sent.writings.length ? ['Writing'] : []), ...sent.files.map(({ what }) => what)];
  if (n || !parts.length) parts.push(n + (n === 1 ? ' photo' : ' photos'));
  return MGradeAudio.words(given, n, parts.join(' · '));
}

/** "Sent Oct 30 · 2 photos", "Handed in on paper", or a group's: "Sent by Priya S. for the group, Nov 3 · 4 photos".
    `of`: whose work and on what. */
export function sentLine(
  of: Pick<PhoneWorkAnswer, 'enrollment_id' | 'assessment_id'> | null | undefined,
  verb: string | null | undefined,
  cid: string,
) {
  const [sid, aid] = [of?.enrollment_id, of?.assessment_id];
  if (!sid || !aid) return '';
  const given = work(cid, sid, aid);
  const sent = workAt(cid, sid, aid)?.sent;
  if (!given || !sent) return '';
  if (sent.how === 'paper') return 'Handed in on paper';
  const what = ' · ' + whatText(sent, { ...given, enrollment_id: sid, assessment_id: aid });
  if (!given.group) return (verb || 'Sent') + (sent.day ? ' ' + sent.day : '') + what;
  const by = sent.how === 'teacher' ? null : studentAt(cid, sent.senderId);
  const last = by ? by.lastName.trim() : '';
  const who = by ? 'Sent by ' + by.shortName + (last ? ' ' + last.charAt(0) + '.' : '') : 'Added by you';
  return who + ' for the group' + (sent.day ? ', ' + sent.day : '') + what;
}

/** Marked Missing. */
export const isMissing = (cid: string, sid: string, aid: string) =>
  readMark(cellOf(cid, sid, aid)).status === 'missing';

/** "Missing · Due Oct 26", or "Not In · Due Oct 26". */
export function notInLine(cid: string, a: Assessment, sid: string) {
  const due = a.dueShort || a.assignedShort;
  return (isMissing(cid, sid, a.id) ? 'Missing' : 'Not In') + (due ? ' · Due ' + due : '');
}

/** "7 Days Late", "1 Day Late", or '' when it isn't. */
export const lateText = (days: number) => (days ? days + (days === 1 ? ' Day Late' : ' Days Late') : '');
