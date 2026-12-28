// What is kept of the work students hand in, thing by thing, and how each field is read. fields.ts has the rest.
import type { AssessmentId, BulletinId, FileId, HandinId, StudentId } from './ids.ts';
import { amount, idOf, isFields, isOn, list, number, oneOf, text, whole, words } from './reads.ts';
import type { Put } from './reads.ts';

/** Everyone who was ever in it. `by`: who took them out; null, they left by themselves. */
const members = (put: Put) =>
  Array.isArray(put)
    ? put.filter(isFields).flatMap(({ student: id, joined, left, by }) => {
        const student = idOf<StudentId>()(id);
        return student ? [{ student, joined: text(joined), left: words(left), by: idOf<StudentId>()(by) }] : [];
      })
    : [];
/** The teacher's, and which asking it was to. */
const answer = (put: Put) =>
  isFields(put) ? { said: oneOf('ok', 'no', 'changed')(put.said), of: text(put.of) } : null;

export const WORK_FIELDS = {
  handin: {
    student: idOf<StudentId>(),
    work: idOf<AssessmentId>(),
    /** 1, then one more each time it was sent back for revision. */
    version: (put: Put) => amount(put) ?? 1,
    onPaper: isOn,
    isByStudent: isOn,
    isLate: isOn,
    note: text,
    followedPlan: (put: Put) => (put === 'yes' || put === 'partly' || put === 'no' ? put : null),
    /** { url, by, at }. `by`: whoever in the group sent it. */
    link: whole,
    /** What they typed, or a Word file their teacher added. Given as the hand-in is made. */
    writing: whole,
    /** { ms, by, at, isLate, transcript }: the transcript is the students' own. Its parts are files. */
    recording: whole,
    /** One the teacher made: { lang, lines: [{ at, part, text }] }. Students never see it. */
    transcript: whole,
  },
  file: {
    /** What it was handed in with, the assignment it is a handout or a quiz's picture of, or what it was posted with. */
    handin: idOf<HandinId>(),
    work: idOf<AssessmentId>(),
    bulletin: idOf<BulletinId>(),
    /** For a page of a handout, that handout. */
    partOf: idOf<FileId>(),
    kind: oneOf('page', 'original', 'audio', 'handout', 'link', 'picture'),
    position: number,
    /** 0, 90, 180 or 270. */
    rotation: number,
    title: text,
    url: words,
    type: text,
    bytes: number,
    smallBytes: amount,
    sha256: words,
    width: amount,
    height: amount,
    /** A part of a recording: { part, name, by, speakers, ms, keep, peaks }. Only the ranges in `keep` are heard. */
    audio: whole,
    /** What a part's sound is called in the bucket, in place of its own id. */
    storedAs: words,
    isByStudent: isOn,
    /** When the server had it whole. Null: it is still on the device it was added on. */
    arrivedAt: words,
  },
  /** One mark on a page, or one comment on a piece of writing or a recording. `markups.ts` reads them. */
  markup: {
    handin: idOf<HandinId>(),
    file: idOf<FileId>(),
    put: whole,
    /** The student has it as it is now. */
    isGiven: isOn,
    /** The student has it, as it is now or as it was. */
    wasGiven: isOn,
    /** What the student has, where it isn't what is here now. */
    givenBefore: whole,
  },
  /** A group students made for a piece of work. `teams.ts` reads them. */
  team: {
    work: idOf<AssessmentId>(),
    code: text,
    startedBy: idOf<StudentId>(),
    members,
    needsOk: isOn,
    askedAt: text,
    answer,
  },
  try: {
    student: idOf<StudentId>(),
    work: idOf<AssessmentId>(),
    /** The first is 1. */
    place: number,
    asked: whole,
    answers: whole,
    fixes: whole,
    startedAt: words,
    sentAt: words,
    /** Its questions that were answered before the teacher last changed them. */
    changed: list,
    isReopened: isOn,
  },
} as const;

/** Those a student or the server writes. A device only reads them, and the server refuses a change to one. */
export const READ_ONLY: Readonly<Record<string, readonly string[]>> = {
  handin: ['isByStudent', 'isLate', 'note', 'followedPlan', 'link', 'recording'],
  file: ['audio', 'storedAs', 'isByStudent', 'arrivedAt'],
  markup: ['isGiven', 'wasGiven', 'givenBefore'],
  try: ['asked', 'answers', 'fixes', 'startedAt', 'sentAt', 'changed'],
  team: ['here', 'work', 'code', 'startedBy', 'members', 'needsOk', 'askedAt'],
  reply: ['here', 'form', 'student', 'answers', 'sentAt'],
  feedback: [
    'here',
    'student',
    'work',
    'makesSense',
    'question',
    'plan',
    'planAt',
    'wentWell',
    'sentAt',
    'answerSeenAt',
    'makesSenseNow',
    'followUp',
    'followUpAt',
    'followUpSeenAt',
  ],
  bulletin: ['postedAt'],
};
