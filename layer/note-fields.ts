// What is kept of notes, goals, reflections and bulletins, and what is a teacher's own, thing by thing, and how each field
// is read. fields.ts has the rest.
import type {
  AssessmentId,
  BulletinId,
  CompetencyId,
  FileId,
  FormId,
  ObservationId,
  StarterId,
  StudentId,
} from './ids.ts';
import { amount, idOf, idsOf, isFields, isOn, list, number, oneOf, orNull, text, whole, words } from './reads.ts';
import type { Put } from './reads.ts';

const TYPES = ['strength', 'growth', 'concern', 'note'] as const;

/** What was written, and when. */
const said = (put: Put) => (isFields(put) ? { words: text(put.words), at: text(put.at) } : null);
/** 1 Beginning to 4 Leading, or null. */
const selfSaid = (put: Put) =>
  isFields(put) ? { step: amount(put.step), words: text(put.words), goal: text(put.goal), at: text(put.at) } : null;

/** A bulletin's files. Each page is a stored file of its own. `isAdded`: put on it once it was posted, so it is shown when it
    is stored, and the bulletin doesn't wait for it. */
const papers = (put: Put) =>
  Array.isArray(put)
    ? put.filter(isFields).map(({ name, kind, pages, isAdded }) => ({
        name: text(name),
        kind: oneOf('photo', 'pdf')(kind),
        pages: idsOf<FileId>()(pages),
        ...(isAdded === true && { isAdded }),
      }))
    : [];

export const NOTE_FIELDS = {
  /** What a teacher noticed about one student. `observations.ts` reads these two. */
  observation: {
    student: idOf<StudentId>(),
    words: text,
    type: orNull(...TYPES),
    /** 'reflection': saved from what the student wrote. */
    context: words,
    tags: list,
    /** The day it was noticed. */
    day: words,
    work: idOf<AssessmentId>(),
    competency: idOf<CompetencyId>(),
    starter: idOf<StarterId>(),
  },
  followup: {
    observation: idOf<ObservationId>(),
    kind: orNull('called_home', 'spoke_with_student', 'still_happening', 'resolved'),
    words: text,
  },
  /** One student on one competency, beside their marks. `progress.ts` reads these two. */
  progress: {
    student: idOf<StudentId>(),
    competency: idOf<CompetencyId>(),
    goal: said,
    said: (put: Put) =>
      isFields(put) ? { words: text(put.words), confidence: amount(put.confidence), at: text(put.at) } : null,
    /** Set by the teacher over the one worked out, and why. */
    level: (put: Put) =>
      isFields(put) ? { level: number(put.level), reason: text(put.reason), at: text(put.at) } : null,
  },
  /** BC's Core Competencies, as the student told their teacher, in one term. 0: the class has no terms. */
  selfassessment: {
    student: idOf<StudentId>(),
    term: number,
    COM: selfSaid,
    COL: selfSaid,
    CT: selfSaid,
    CRT: selfSaid,
    PPI: selfSaid,
    PAR: selfSaid,
    SAR: selfSaid,
  },
  /** `forms.ts` reads these three. */
  form: {
    kind: oneOf('custom', 'about_me', 'core_reflection', 'goal_checkin'),
    title: text,
    about: words,
    report: amount,
    template: words,
    /** The form it rides on. */
    parent: idOf<FormId>(),
    opens: words,
    closes: words,
    isOn,
    familyWords: words,
  },
  ask: {
    form: idOf<FormId>(),
    words: text,
    kind: oneOf(
      'text',
      'short_set',
      'scale4',
      'choice',
      'goal_status',
      'core_pick',
      'rating',
      'date',
      'ranking',
      'likert',
      'section',
    ),
    options: whole,
    cores: list,
    repeated: words,
    isPrivate: isOn,
    translations: whole,
    position: number,
  },
  reply: { form: idOf<FormId>(), student: idOf<StudentId>(), answers: whole, sentAt: text },
  /** What a student said about their feedback on one piece of work. `feedback.ts` reads it. */
  feedback: {
    student: idOf<StudentId>(),
    work: idOf<AssessmentId>(),
    makesSense: isOn,
    question: words,
    plan: words,
    planAt: words,
    wentWell: words,
    sentAt: text,
    answer: said,
    answerSeenAt: words,
    /** Null: they haven't said since the answer. */
    makesSenseNow: (put: Put) => (typeof put === 'boolean' ? put : null),
    followUp: words,
    followUpAt: words,
    followUpAnswer: said,
    followUpSeenAt: words,
  },
  /** `bulletins.ts` reads these two. */
  bulletin: {
    kind: oneOf('announcement', 'reminder'),
    words: text,
    link: words,
    linkTitle: words,
    files: papers,
    isPinned: isOn,
    /** Its last day at the top. */
    pinnedUntil: words,
    work: idOf<AssessmentId>(),
    reactionsOn: isOn,
    editedAt: words,
    /** When the server had it. Null: not sent yet. */
    postedAt: words,
  },
  /** Shown again, to one student or, with none named, to everyone who hasn't seen it. */
  reminder: { bulletin: idOf<BulletinId>(), student: idOf<StudentId>() },
  /** A teacher's own, in no class. `own.ts` reads these four. */
  starter: { words: text, type: orNull(...TYPES), context: words, tags: list, position: number },
  sentence: { words: text, slots: list, condition: whole, uses: number },
  wording: { key: text, level: number, words },
  preference: { key: text, put: (put: Put) => put ?? null },
} as const;

/** The things there is one of for each of these. Whatever is first written on it makes it. */
export const KEYS: Readonly<Record<string, readonly string[]>> = {
  noschool: ['day'],
  report: ['student', 'report'],
  progress: ['student', 'competency'],
  selfassessment: ['student', 'term'],
  wording: ['key', 'level'],
  preference: ['key'],
};
