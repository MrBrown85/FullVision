// What a student said of themselves in the class's questionnaires: About Me, the Goal Check-In and their reflections. All
// of it is the student's own words. An answer meant only for the teacher is `note`, and never among the rest.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsIfAny, fieldsOf, listIfAny, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { CONFIDENCE_LABELS, CORE_COMPETENCIES } from '../shared/constants.ts';
import { Questionnaires } from '../shared/questionnaires.ts';
import { StudentVoice } from '../shared/student-voice.ts';

interface QuestionAnswered {
  readonly question: string;
  /** '' when it was left blank. */
  readonly answer: string;
}

const ABOUT_PARTS = ['learns', 'goodAt', 'hard', 'outside', 'languages'] as const;

interface AboutAnswered extends QuestionAnswered {
  /** Which of the questions every class is asked it answers. Null for another. */
  readonly part: (typeof ABOUT_PARTS)[number] | null;
}

export interface AboutMe {
  /** The moment it was sent. */
  readonly at: string;
  /** "HAR-jote", with the loud part in capitals. '' when not said. */
  readonly sayName: string;
  /** For the teacher alone. '' for none. */
  readonly note: string;
  readonly answers: readonly AboutAnswered[];
  /** What they want to get better at. '' for none. */
  readonly goal: string;
}

export interface CheckIn {
  readonly at: string;
  /** "Working On It". '' when not said. */
  readonly status: string;
  /** What they will do next. '' when not said. */
  readonly next: string;
  /** The Core Competency they picked, and their goal for it. */
  readonly core: string;
  readonly coreGoal: string;
}

/** The step chosen on a self-assessment. */
interface StepChosen {
  /** The Core Competency's name, '' for none. */
  readonly name: string;
  readonly question: string;
  /** 1 Beginning to 4 Leading, 0 for none. */
  readonly step: number;
  readonly why: string;
}

/** A group of answers under a heading, '' for none, or of steps. */
interface ReflectionPart {
  readonly heading: string;
  readonly under: string;
  readonly answers: readonly QuestionAnswered[];
  readonly steps: readonly StepChosen[];
}

export interface Reflection {
  readonly id: string;
  readonly title: string;
  readonly at: string;
  /** A ready-made reflection's. '' for one the teacher made. */
  readonly theme: string;
  readonly parts: readonly ReflectionPart[];
}

/** Anything they sent, About Me and the Goal Check-In too, as it was asked. */
interface SentAnswers {
  /** The questionnaire's. */
  readonly id: string;
  readonly title: string;
  readonly at: string;
  /** Those with an answer, but none meant only for the teacher. */
  readonly answers: readonly QuestionAnswered[];
}

export interface Voice {
  readonly isAboutOn: boolean;
  readonly about: AboutMe | null;
  readonly checkIn: CheckIn | null;
  /** The newest first. */
  readonly reflections: readonly Reflection[];
  /** The same, with the rest. */
  readonly sent: readonly SentAnswers[];
}

const hasAsked = (classId: ClassId, kind: string): boolean =>
  Questionnaires.list(classId).some(asked => {
    const { kind: of, is_on: isOn } = fieldsOf(asked);
    return of === kind && Boolean(isOn);
  });

export const coreNameOf = (id: string): string => CORE_COMPETENCIES.find(core => core.id === id)?.label ?? id;

const promptOf = (item: Fields): string => textOf(fieldsOf(item['q'])['prompt']);
const kindOf = (item: Fields): string => textOf(fieldsOf(item['q'])['kind']);

/** An answer as the ready-made questionnaires keep it: words, or a list of choices. */
function plainWords(value: unknown): string {
  const { text, json } = fieldsOf(value);
  return textOf(text).trim() ? textOf(text) : listIfAny(json).map(textOf).join(', ');
}
const saidIn = (item: unknown): string => plainWords(fieldsOf(item)['v']);

const READY_MADE = ['text', 'choice', 'short_set', 'scale4', 'goal_status', 'core_pick'];

/** A teacher's own reflection asks in kinds the ready-made ones don't. */
function wordsOf(item: Fields): string {
  if (READY_MADE.includes(kindOf(item)) || !item['v']) return plainWords(item['v']);
  const said: unknown = Reflect.apply(StudentVoice.answerText, StudentVoice, [item['q'], item['v']]);
  return textOf(said);
}

/** Every answer in the order today's page has them, but the name, the goal and the note, which have their own places. */
function aboutAnswers(about: Fields): AboutMe['answers'] {
  const named = ABOUT_PARTS.map(part => ({ part, item: fieldsOf(about[part]) }));
  const rest = listOf(about['rest'])
    .map(row => ({ part: null, item: fieldsOf(row) }))
    .filter(({ item }) => !fieldsOf(item['q'])['teacher_only']);
  return [...named, ...rest]
    .map(({ part, item }) => ({ part, question: promptOf(item), answer: saidIn(item) }))
    .filter(({ answer }) => answer);
}

const aboutOf = (about: Fields): AboutMe => ({
  at: textOf(about['at']),
  sayName: saidIn(about['say']),
  note: saidIn(about['note']),
  answers: aboutAnswers(about),
  goal: saidIn(about['goal']),
});

const checkInOf = (checkIn: Fields): CheckIn => ({
  at: textOf(checkIn['at']),
  status: saidIn(checkIn['status']),
  next: saidIn(checkIn['next']),
  core: coreNameOf(saidIn(checkIn['core'])),
  coreGoal: saidIn(checkIn['coreGoal']),
});

const PART: ReflectionPart = { heading: '', under: '', answers: [], steps: [] };

/** A few short answers together, such as a Personal Shield, with the blanks shown. */
function shieldOf(item: Fields): ReflectionPart {
  const labels = listOf(fieldsOf(fieldsOf(item['q'])['options'])['labels']).map(textOf);
  const values = listIfAny(fieldsOf(item['v'])['json']).map(textOf);
  const heading = /shield/i.test(promptOf(item)) ? 'Personal Shield' : promptOf(item);
  const names = labels.length ? labels : values.map((_, at) => `Answer ${at + 1}`);
  return {
    ...PART,
    heading,
    answers: names.map((question, at) => ({ question, answer: values[at]?.trim() ?? '' })),
  };
}

function stepsOf(item: Fields): ReflectionPart {
  const { json, num } = fieldsOf(item['v']);
  const { levels, why } = fieldsIfAny(json);
  const cores = listOf(fieldsOf(item['q'])['core_ids']).map(textOf);
  const one = (core: string): StepChosen => {
    const said = typeof why === 'object' ? textOf(fieldsOf(why)[core]) : textOf(why) || (core ? '' : saidIn(item));
    const step = numberOf(core ? fieldsOf(levels)[core] : num) ?? 0;
    return { name: core && coreNameOf(core), question: promptOf(item), step, why: said };
  };
  return { ...PART, heading: 'Self-Assessment', steps: (cores.length ? cores : ['']).map(one) };
}

/** The rest of the questions. A section heading the teacher put in starts a group of its own. */
function writtenOf(items: readonly Fields[]): readonly ReflectionPart[] {
  const parts: ReflectionPart[] = [PART];
  for (const item of items) {
    const last = parts.at(-1) ?? PART;
    if (kindOf(item) === 'section') {
      const under = textOf(fieldsOf(fieldsOf(item['q'])['options'])['subtitle']);
      parts.push({ ...PART, heading: promptOf(item), under });
    } else {
      const answers = [...last.answers, { question: promptOf(item), answer: wordsOf(item) }];
      parts[parts.length - 1] = { ...last, answers };
    }
  }
  return parts.filter(({ heading, answers }) => heading || answers.length);
}

function reflectionOf(entry: Fields): Reflection {
  const items = listOf(entry['items']).map(fieldsOf);
  const those = (kind: string) => items.filter(item => kindOf(item) === kind);
  const written = items.filter(item => !['short_set', 'scale4'].includes(kindOf(item)));
  return {
    id: textOf(entry['rid']),
    title: textOf(entry['title']),
    at: textOf(entry['at']),
    theme: entry['kind'] === 'custom' ? '' : textOf(entry['theme']),
    // What they wrote goes with the shield it follows, before the self-assessment.
    parts: [...those('short_set').map(shieldOf), ...writtenOf(written), ...those('scale4').map(stepsOf)],
  };
}

/** "Thinking: Confident. I asked why", a line for each Core Competency. */
function stepLines(item: Fields): string {
  const { levels: chosen, why: whys } = fieldsIfAny(fieldsOf(item['v'])['json']);
  const [levels, why] = [fieldsOf(chosen), fieldsIfAny(whys)];
  const asked = listOf(fieldsOf(item['q'])['core_ids']).map(textOf);
  return (asked.length ? asked : Object.keys(levels))
    .filter(core => levels[core] || why[core])
    .map(core => {
      const step = textOf(fieldsOf(CONFIDENCE_LABELS)[textOf(levels[core])]) || 'No step';
      return `${coreNameOf(core)}: ${step}${why[core] ? `. ${textOf(why[core])}` : ''}`;
    })
    .join('\n');
}

/** The whole answer in one piece of text. '' for none. */
function inWords(item: Fields): string {
  if (!item['v']) return '';
  if (kindOf(item) === 'scale4') return stepLines(item);
  if (!READY_MADE.includes(kindOf(item))) return wordsOf(item);
  const { text, num, json } = fieldsOf(item['v']);
  const picks = listIfAny(json)
    .map(textOf)
    .filter(pick => pick.trim());
  if (picks.length) return picks.join(', ');
  if (!textOf(text).trim()) return String(numberOf(num) ?? '');
  return kindOf(item) === 'core_pick' ? coreNameOf(textOf(text).trim()) : textOf(text);
}

const sentOf = (entry: Fields): SentAnswers => ({
  id: textOf(entry['qid']),
  title: textOf(entry['title']),
  at: textOf(entry['at']),
  answers: listOf(entry['items'])
    .map(fieldsOf)
    .filter(item => !fieldsOf(item['q'])['teacher_only'])
    .map(item => ({ question: promptOf(item), answer: inWords(item) }))
    .filter(({ answer }) => answer),
});

/** `sent`: the student's answers as StudentVoice.entries has them, the newest first. */
export function voiceIn(sent: Parameters<typeof StudentVoice.profile>[0], isAboutOn: boolean): Voice {
  const { about, checkin, reflections } = StudentVoice.profile(sent);
  return {
    isAboutOn,
    about: about ? aboutOf(fieldsOf(about)) : null,
    checkIn: checkin ? checkInOf(fieldsOf(checkin)) : null,
    reflections: listOf(reflections).map(entry => reflectionOf(fieldsOf(entry))),
    sent: sent.map(entry => sentOf(fieldsOf(entry))),
  };
}

export const readVoice = kept((classId: ClassId, studentId: StudentId): Voice =>
  voiceIn(StudentVoice.entries(classId, studentId), hasAsked(classId, 'about_me')),
);
