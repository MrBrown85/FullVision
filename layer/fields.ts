// Everything of a class a device may change that isn't a mark, thing by thing, and how each field is read. The database
// keeps the same list (database/tables/095-field.sql) and refuses anything else.
import type {
  AskId,
  AssessmentId,
  BulletinId,
  CategoryId,
  CheckboxId,
  ClassId,
  CompetencyId,
  CourseId,
  CriterionId,
  FeedbackId,
  FileId,
  FolderId,
  FollowUpId,
  FormId,
  HandinId,
  MarkupId,
  ObservationId,
  PassageId,
  NoSchoolId,
  PersonId,
  PreferenceId,
  PrintedId,
  ProgressId,
  QuestionId,
  ReminderId,
  ReplyId,
  ReportId,
  RubricId,
  SelfAssessmentId,
  SentenceId,
  StarterId,
  StickerId,
  StudentId,
  TeamId,
  TryId,
  UnitId,
  WordingId,
} from './ids.ts';
import {
  amount,
  choice,
  idOf,
  idsOf,
  isFields,
  isOn,
  isOnUnlessOff,
  list,
  number,
  oneOf,
  orNull,
  text,
  whole,
  words,
} from './reads.ts';
import type { Put } from './reads.ts';
import { NOTE_FIELDS } from './note-fields.ts';
import { REPORT_FIELDS } from './report-fields.ts';
import { WORK_FIELDS } from './work-fields.ts';

/** One reporting term. Days are YYYY-MM-DD. */
interface Term {
  readonly number: number;
  readonly name: string;
  readonly starts: string;
  readonly ends: string;
}

/** One of a rubric's own levels, the lowest first. `k` is its place, 1 to 6; `sign`: 1 for +, -1 for −. */
interface OwnLevel {
  readonly k: number;
  readonly name: string;
  readonly level: number;
  readonly sign: number;
}
const ownLevels = (put: Put): readonly OwnLevel[] | null =>
  Array.isArray(put)
    ? put.filter(isFields).map(own => ({
        k: number(own.k),
        name: text(own.name),
        level: number(own.level),
        sign: number(own.sign),
      }))
    : null;

/** Comments kept with a row, each at the level it was given. */
const levelComments = (put: Put): readonly { readonly level: number; readonly text: string }[] =>
  Array.isArray(put) ? put.filter(isFields).map(each => ({ level: number(each.level), text: text(each.text) })) : [];

const byLevel =
  <T>(read: (put: Put) => T) =>
  (put: Put): Readonly<Record<string, T>> =>
    Object.fromEntries(Object.entries(whole(put) ?? {}).map(([level, each]) => [level, read(each)]));
const wordsByLevel = byLevel(text);
const pointsByLevel = byLevel(number);

/** Until when late work is taken: for good, up to a day, not at all, or to the end of the term. */
const afterDue = oneOf('keep', 'until', 'stop', 'term');
/** When a piece is due, and until when late work is taken. */
export interface DayDates {
  readonly due: string;
  readonly late: ReturnType<typeof afterDue>;
  readonly until: string;
}
export interface DayMove {
  readonly work: AssessmentId;
  readonly from: DayDates;
  readonly to: DayDates;
}
const dates = (put: Put): DayDates => {
  const { due, late, until } = whole(put) ?? {};
  return { due: text(due), late: afterDue(late), until: text(until) };
};
const moves = (put: Put): readonly DayMove[] =>
  Array.isArray(put)
    ? put.filter(isFields).flatMap(({ work: id, from, to }) => {
        const work = idOf<AssessmentId>()(id);
        return work ? [{ work, from: dates(from), to: dates(to) }] : [];
      })
    : [];

const groups = (put: Put): readonly (readonly StudentId[])[] =>
  Array.isArray(put) ? put.map((each: Put) => idsOf<StudentId>()(each)) : [];

/** Null: it is not a quiz. */
function quiz(put: Put) {
  const set = whole(put);
  return (
    set && {
      shufflesQuestions: isOn(set.shufflesQuestions),
      shufflesChoices: isOn(set.shufflesChoices),
      /** 1, 2, or 0 for as many as they like. */
      tries: number(set.tries),
      counts: oneOf('best', 'latest')(set.counts),
      shows: oneOf('answers', 'right', 'grade')(set.shows),
      showsTotal: isOn(set.showsTotal),
      afterDue: oneOf('stop', 'until', 'keep', 'term')(set.afterDue),
      openUntil: words(set.openUntil),
      /** What each answer put right gives back. Null: students don't correct it. */
      corrections: orNull('nothing', 'half', 'all')(set.corrections),
    }
  );
}

const terms = (put: Put): readonly Term[] | null =>
  Array.isArray(put)
    ? put.filter(isFields).map(term => ({
        number: number(term.number),
        name: text(term.name),
        starts: text(term.starts),
        ends: text(term.ends),
      }))
    : null;

export const FIELDS = {
  class: {
    name: text,
    grade: words,
    block: words,
    description: words,
    lateWork: words,
    colour: words,
    timeZone: (put: Put) => text(put) || 'America/Vancouver',
    isArchived: isOn,
    courses: list,
    /** The teacher's own, to tag an observation with. */
    tags: list,
    terms,
    gradingStyle: oneOf('proficiency', 'letter', 'both'),
    method: oneOf('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
    decay: amount,
    recentLimit: amount,
    levelOrder: oneOf('desc', 'asc'),
    foldersAsOne: isOnUnlessOff,
    coursesEqual: isOn,
    scale: whole,
    typeWeights: whole,
    roundPercent: choice,
    studentPage: isOn,
    /** Null: never chosen, so a grade shows as soon as it is saved. */
    returns: (put: Put) => (put === 'on_return' || put === 'on_save' ? put : null),
    cardsWorkUntil: words,
    sendWork: isOn,
    keepPhotos: oneOf('end_of_year', 'end_of_term'),
    reflect: isOn,
    showOverall: isOn,
    /** What Print Reports prints, and how: the page says what each part of it means. */
    reportSetup: whole,
  },
  category: { name: text, weight: number, counting: oneOf('points', 'percent'), position: number },
  unit: { name: text, colour: words, position: number },
  course: { name: text, colour: words, position: number },
  folder: { name: text, colour: words, isOne: isOnUnlessOff, position: number },
  competency: {
    name: text,
    code: words,
    words,
    source: words,
    iCan: list,
    heading: words,
    bankId: words,
    colour: words,
    course: idOf<CourseId>(),
    folder: idOf<FolderId>(),
    position: number,
  },
  /** A No School day. `no-school.ts` reads it. */
  noschool: { day: text, moves },
  /** Who a student is. `students.ts` reads them with their place in a class. */
  person: { firstName: text, lastName: text, preferred: text, pronouns: text, schoolNumber: text, born: words },
  student: {
    person: idOf<PersonId>(),
    position: number,
    designations: list,
    isFlagged: isOn,
    /** Show Overall Grade on their page. Null: as the class has it. */
    showOverall: choice,
    pagePaused: isOn,
    /** The teacher's own, about them. */
    note: text,
  },
  /** The code on a student's sticker sheet. `stickers.ts` reads it. */
  sticker: { student: idOf<StudentId>(), code: text, isRetired: isOn },
  /** `rubrics.ts` reads these three together. `copyOf`: the row or box it was first copied from, in this class. */
  rubric: {
    name: text,
    style: oneOf('standard', 'advanced', 'single_point'),
    /** Null: the four every class has. */
    levels: ownLevels,
    competencies: idsOf<CompetencyId>(),
    comments: list,
    copyGroup: words,
    position: number,
  },
  criterion: {
    rubric: idOf<RubricId>(),
    copyOf: idOf<CriterionId>(),
    name: text,
    words: wordsByLevel,
    /** Null: 4, 3, 2 and 1. */
    points: (put: Put) => (put ? pointsByLevel(put) : null),
    weight: (put: Put) => amount(put) ?? 1,
    competencies: idsOf<CompetencyId>(),
    comments: levelComments,
    isEach: isOn,
    position: number,
  },
  checkbox: {
    criterion: idOf<CriterionId>(),
    copyOf: idOf<CheckboxId>(),
    level: number,
    label: text,
    position: number,
  },
  assessment: {
    title: text,
    description: text,
    category: idOf<CategoryId>(),
    unit: idOf<UnitId>(),
    /** '' only on work from before, which counts from the day a grade was first given. */
    assigned: text,
    due: words,
    isDraft: isOn,
    position: number,
    copyGroup: words,
    scoring: oneOf('levels', 'points', 'complete', 'reading'),
    outOf: amount,
    rubric: idOf<RubricId>(),
    competencies: idsOf<CompetencyId>(),
    core: list,
    kind: text,
    factor: (put: Put) => amount(put) ?? 1,
    showsFactored: isOn,
    way: oneOf('alone', 'pair', 'group'),
    groups,
    groupCount: amount,
    leftOut: idsOf<StudentId>(),
    /** Rows graded for each student: a competency, or a rubric row by what its marks are kept under. */
    eachStudent: list,
    selfGroups: oneOf('no', 'yes', 'ok'),
    selfGroupMax: amount,
    /** What students may send in: photos, files, writing, recording, link. */
    takes: list,
    /** How long a recording is to be, in minutes. Only a guide. */
    recordingMinutes: amount,
    /** Whether that is for a whole group, or for each student. */
    recordingPer: oneOf('all', 'each'),
    afterDue,
    acceptUntil: words,
    groupWork: oneOf('each', 'group'),
    showsMarkup: isOnUnlessOff,
    quiz,
    /** Everyone has the answers, so corrections are over. */
    /** The day Show Answers to Everyone was pressed: from then on nothing is corrected. */
    fixesClosed: words,
  },
  passage: { work: idOf<AssessmentId>(), title: text, words: text },
  question: {
    work: idOf<AssessmentId>(),
    passage: idOf<PassageId>(),
    competency: idOf<CompetencyId>(),
    kind: oneOf('choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order'),
    prompt: text,
    points: (put: Put) => amount(put) ?? 1,
    isMultiple: isOn,
    choices: (put: Put) => put ?? null,
    /** What else a student is shown. */
    body: whole,
    /** The right answer, how it is marked and why. Never sent to a student before the return. */
    answer: whole,
    /** However each student answered. */
    forEveryone: (put: Put) => (put === 'full_points' || put === 'dropped' ? put : null),
    position: number,
  },
  ...WORK_FIELDS,
  ...REPORT_FIELDS,
  ...NOTE_FIELDS,
} as const;

export interface ThingIds {
  readonly class: ClassId;
  readonly category: CategoryId;
  readonly unit: UnitId;
  readonly course: CourseId;
  readonly folder: FolderId;
  readonly competency: CompetencyId;
  readonly noschool: NoSchoolId;
  readonly person: PersonId;
  readonly student: StudentId;
  readonly sticker: StickerId;
  readonly rubric: RubricId;
  readonly criterion: CriterionId;
  readonly checkbox: CheckboxId;
  readonly assessment: AssessmentId;
  readonly passage: PassageId;
  readonly question: QuestionId;
  readonly handin: HandinId;
  readonly file: FileId;
  readonly markup: MarkupId;
  readonly try: TryId;
  readonly team: TeamId;
  readonly report: ReportId;
  readonly printed: PrintedId;
  readonly observation: ObservationId;
  readonly followup: FollowUpId;
  readonly progress: ProgressId;
  readonly selfassessment: SelfAssessmentId;
  readonly form: FormId;
  readonly ask: AskId;
  readonly reply: ReplyId;
  readonly feedback: FeedbackId;
  readonly bulletin: BulletinId;
  readonly reminder: ReminderId;
  readonly starter: StarterId;
  readonly sentence: SentenceId;
  readonly wording: WordingId;
  readonly preference: PreferenceId;
}
export type ThingName = keyof typeof FIELDS;
type Readers<T extends ThingName> = (typeof FIELDS)[T];
/** What is in a thing of this kind. */
export type Fields<T extends ThingName> = {
  readonly [F in keyof Readers<T>]: Readers<T>[F] extends (put: Put) => infer V ? V : never;
};
/** Any field of any thing. `here`: made, deleted or put back. `forever`: a withdrawn student, or deleted work or a rubric, deleted for good. */
export type FieldName = { [T in ThingName]: keyof Readers<T> }[ThingName] | 'here' | 'forever' | 'goneAt' | 'madeAt';
