// See Answers for the Mac: a reflection counted for the class, or one student's whole, with every name it needs.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { readPageStudents } from '../../../data-api/pageStudents.ts';
import { areAnswersRead, readSent } from '../../../data-api/reflectAnswers.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { readCores, readReflections } from '../../../data-api/reflections.ts';
import type { Asked, Bar, Counted, Said } from '../model/answers.ts';
import { answerLines, asked, answersSaid, countAnswers, shade } from '../model/answers.ts';
import { shortDay } from '../model/cards.ts';
import { shortName } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';

interface NamedStudent {
  readonly id: StudentId;
  readonly name: string;
}
interface AnswerBar {
  readonly name: string;
  readonly students: readonly NamedStudent[];
  /** How dark a grid's number is, 0 to 6. */
  readonly shade: number;
}
interface AnswerSaid {
  readonly student: NamedStudent;
  readonly words: string;
}
interface AnswerRow {
  readonly statement: string;
  readonly cells: readonly AnswerBar[];
}
/** Bars with what was written beside them. A competency's has its name. */
interface AnswerPart {
  readonly name: string;
  readonly bars: readonly AnswerBar[];
  readonly said: readonly AnswerSaid[];
  /** What to call what was written: "Why?" */
  readonly saidAs: string;
}
export type AnswerKind = 'heading' | 'words' | 'bars' | 'order' | 'grid' | 'cores';
interface AnsweredQuestion {
  readonly id: string;
  /** "3. What helped you?" */
  readonly title: string;
  readonly subtitle: string;
  readonly isPrivate: boolean;
  readonly kind: AnswerKind;
  /** "12 answers", '' for a heading. */
  readonly count: string;
  readonly isAnswered: boolean;
  readonly parts: readonly AnswerPart[];
  readonly columns: readonly string[];
  readonly rows: readonly AnswerRow[];
}
interface AnsweredSection {
  /** '' for the reflection's own questions. */
  readonly title: string;
  readonly questions: readonly AnsweredQuestion[];
}
interface AnswersNow {
  readonly title: string;
  /** "12 of 27 answered · Open · Until Feb 1" */
  readonly says: string;
  readonly missing: readonly NamedStudent[];
  readonly students: readonly NamedStudent[];
  /** Those who have, for the picker. */
  readonly answered: readonly StudentId[];
  readonly sections: readonly AnsweredSection[];
}

const coreName = (id: string): string => readCores().find(core => core.id === id)?.name ?? id;

/** The reflection, then its Goal Check-In, numbered on from it. */
function formsOf(classId: ClassId, reflection: Reflection) {
  let after = 0;
  return [reflection, ...(reflection.checkIn ? [reflection.checkIn] : [])].map((each, at) => {
    const sent = readSent(classId, each.id);
    const { live, removed, last } = asked(each.questions, sent, after);
    after = last;
    return { title: at ? each.title || REFLECT_LABELS.checkIn : '', live, removed, sent };
  });
}

const titled = ({ question, number }: Asked): string => `${number === null ? '' : `${number}. `}${question.words}`;

function namer(students: readonly PageStudent[]) {
  const names = new Map(students.map(student => [student.id, shortName(student)]));
  const who = (id: StudentId): readonly NamedStudent[] => {
    const name = names.get(id);
    return name === undefined ? [] : [{ id, name }];
  };
  const bar = ({ name, students: ids }: Bar, most = 0): AnswerBar => ({
    name,
    students: ids.flatMap(who),
    shade: shade(ids.length, most),
  });
  const said = (all: readonly Said[]): readonly AnswerSaid[] =>
    all.flatMap(({ studentId, words }) => who(studentId).map(student => ({ student, words })));
  return { who, bar, said };
}

function partsOf(counted: Counted, { bar, said }: ReturnType<typeof namer>): readonly AnswerPart[] {
  const plain = { name: '', bars: [], said: [], saidAs: '' };
  const all = (bars: readonly Bar[]) => bars.map(each => bar(each));
  if (counted.kind === 'words') return [{ ...plain, said: said(counted.said) }];
  if (counted.kind === 'bars')
    return [{ ...plain, bars: all(counted.bars), said: said(counted.more), saidAs: REFLECT_LABELS.otherAnswers }];
  if (counted.kind === 'order') return [{ ...plain, bars: all(counted.items) }];
  if (counted.kind !== 'cores') return [];
  return counted.cores.map(({ name, bars, why }) => ({
    name,
    bars: all(bars),
    said: said(why),
    saidAs: REFLECT_LABELS.why,
  }));
}

function counted(each: Asked, names: ReturnType<typeof namer>): AnsweredQuestion {
  const { question, number, answers } = each;
  const count = countAnswers(question, answers, coreName);
  const isGrid = count.kind === 'grid';
  return {
    id: question.id,
    title: titled(each),
    subtitle: question.subtitle,
    isPrivate: question.isPrivate,
    kind: count.kind,
    count: number === null ? '' : answersSaid(answers.length),
    isAnswered: answers.length > 0,
    parts: partsOf(count, names),
    columns: isGrid ? count.columns : [],
    rows: isGrid
      ? count.rows.map(({ statement, cells }) => ({ statement, cells: cells.map(cell => names.bar(cell, count.most)) }))
      : [],
  };
}

export type AnswersState = 'reading' | 'gone' | 'here';
export function readAnswersState(classId: ClassId, id: string): AnswersState {
  if (!areAnswersRead(classId)) return 'reading';
  return readReflections(classId)?.some(each => each.id === id) ? 'here' : 'gone';
}

/** Null when the reflection is gone, or its answers aren't read yet. */
export function readAnswers(classId: ClassId, id: string): AnswersNow | null {
  const reflection = readReflections(classId)?.find(each => each.id === id);
  if (!reflection || !areAnswersRead(classId)) return null;
  const students = readPageStudents(classId);
  const names = namer(students);
  const forms = formsOf(classId, reflection);
  const { answered, title, stateWords, untilWords } = reflection;
  const removed = forms.flatMap(form => form.removed).map(each => counted(each, names));
  const said = `${answered.length} of ${students.length} answered`;
  return {
    title: title || REFLECT_LABELS.reflection,
    says: [said, stateWords, untilWords].filter(Boolean).join(' · '),
    missing: students.filter(each => !answered.includes(each.id)).flatMap(each => names.who(each.id)),
    students: students.map(({ id: studentId, name }) => ({ id: studentId, name })),
    answered,
    sections: [
      ...forms.map(form => ({ title: form.title, questions: form.live.map(each => counted(each, names)) })),
      ...(removed.length ? [{ title: REFLECT_LABELS.removedQuestions, questions: removed }] : []),
    ],
  };
}

interface SheetLine {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly isPrivate: boolean;
  readonly isHeading: boolean;
  readonly isAnswered: boolean;
  readonly lines: readonly string[];
}
interface SheetSection {
  readonly title: string;
  /** "Sent Nov 3", or that they haven't. '' for questions since removed. */
  readonly sent: string;
  readonly lines: readonly SheetLine[];
}

/** One student's whole reflection. */
export function readAnswerSheet(classId: ClassId, id: string, studentId: StudentId): readonly SheetSection[] {
  const reflection = readReflections(classId)?.find(each => each.id === id);
  const student = readPageStudents(classId).find(each => each.id === studentId);
  if (!reflection || !student) return [];
  const mine = ({ answers }: Asked) => answers.find(each => each.studentId === studentId);
  const lineOf = (each: Asked): SheetLine => {
    const answer = mine(each);
    const isHeading = each.question.kind === 'section';
    const lines = answer ? answerLines(each.question, answer.given, coreName) : [REFLECT_LABELS.noAnswer];
    return {
      id: each.question.id,
      title: titled(each),
      subtitle: each.question.subtitle,
      isPrivate: each.question.isPrivate,
      isHeading,
      isAnswered: answer !== undefined,
      lines: isHeading ? [] : lines,
    };
  };
  const forms = formsOf(classId, reflection);
  const removed = forms.flatMap(form => form.removed).filter(mine);
  return [
    ...forms.map(form => {
      const at = form.sent.find(each => each.studentId === studentId)?.at;
      const sent = at === undefined ? `${student.firstName} hasn’t answered yet.` : `Sent ${shortDay(at)}`;
      return { title: form.title, sent, lines: form.live.map(lineOf) };
    }),
    ...(removed.length ? [{ title: REFLECT_LABELS.removedQuestions, sent: '', lines: removed.map(lineOf) }] : []),
  ];
}
