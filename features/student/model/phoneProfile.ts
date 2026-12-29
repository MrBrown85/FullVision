// A student's Profile on the iPhone, but for what the teacher has noticed (features/observations/model/onStudent.ts):
// who they are, their own words, all their work and where they stand in each competency.
import { readAssessments } from '../../../data-api/assessments.ts';
import { dayOfMoment } from '../../../data-api/classClock.ts';
import type { CompetencyLevel, CompetencyStanding } from '../../../data-api/competencyLevels.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import { readCompetencyScores } from '../../../data-api/competencyScores.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import type { Reflection as ReflectionAsked } from '../../../data-api/reflections.ts';
import { readReflections } from '../../../data-api/reflections.ts';
import type { PieceStatus, StudentPiece } from '../../../data-api/studentPieces.ts';
import { readPieces } from '../../../data-api/studentPieces.ts';
import type { Reflection, Voice } from '../../../data-api/studentVoice.ts';
import { readVoice } from '../../../data-api/studentVoice.ts';
import { readStudents } from '../../../data-api/students.ts';
import { movedOf } from './competencies.ts';
import { stepName } from './goals.ts';
import { LABELS } from './labels.ts';
import { badgesFor, scoreLine } from './phoneCards.ts';
import { newestFirst } from './pieces.ts';
import { counted, shortDay } from './words.ts';

/** A question and its answer, with no question where the card's title says it. */
interface PhoneSaid {
  readonly label: string;
  readonly text: string;
  /** Drawn as a chip: "Working On It". */
  readonly isChip: boolean;
}

interface PhoneSaidCard {
  /** "Oct 4". */
  readonly day: string;
  readonly said: readonly PhoneSaid[];
}

interface PhoneAnswered {
  readonly id: string;
  readonly title: string;
  readonly day: string;
  readonly said: readonly PhoneSaid[];
}

interface PhoneReflections {
  readonly answered: readonly PhoneAnswered[];
  /** The titles of those they were asked and haven't answered. */
  readonly waiting: readonly string[];
}

interface PhoneWork {
  readonly id: AssessmentId;
  readonly title: string;
  readonly status: PieceStatus | null;
  /** "65/80 · 81%". */
  readonly score: string;
  readonly level: number;
  /** "Oct 16 · Labs & Investigations". */
  readonly line: string;
}

interface PhoneScore {
  readonly title: string;
  /** "Oct 16 · Proficient". */
  readonly line: string;
  /** "3−". */
  readonly score: string;
  /** To place it on the chart, never to show. */
  readonly value: number;
  readonly level: number;
  readonly word: string;
}

interface PhoneCompetency {
  readonly id: CompetencyId;
  readonly name: string;
  readonly text: string;
  readonly level: number;
  /** "Now · Proficient", what they can do there, and what comes next. '' for none. */
  readonly nowLabel: string;
  readonly now: string;
  readonly next: string;
  /** The newest five, the oldest of them first. */
  readonly scores: readonly PhoneScore[];
  /** How it has moved, or with no scores what work there is on it. '' for neither. */
  readonly said: string;
  readonly isWorry: boolean;
}

interface PhoneFolder {
  /** '' for the competencies in no folder. */
  readonly name: string;
  readonly note: string;
  readonly text: string;
  readonly level: number;
  readonly competencies: readonly PhoneCompetency[];
}

interface PhoneProfile {
  readonly id: StudentId;
  readonly name: string;
  readonly shortName: string;
  readonly initials: string;
  readonly pronouns: string;
  /** "HAR-jote", with the loud part in capitals. */
  readonly sayName: string;
  /** "G Autism Spectrum Disorder". */
  readonly designations: readonly string[];
  readonly badges: readonly string[];
  readonly flagged: boolean;
  readonly languages: readonly string[];
  /** "Learns Best by Doing". */
  readonly learnsBest: string;
  /** Their note to the teacher alone. */
  readonly note: string;
  readonly goal: PhoneSaidCard;
  readonly about: PhoneSaidCard;
  /** Null until they have come. */
  readonly reflections: PhoneReflections | null;
  readonly work: readonly PhoneWork[];
  readonly missing: number;
  readonly folders: readonly PhoneFolder[];
}

const LEVEL_WORDS = ['', 'Emerging', 'Developing', 'Proficient', 'Extending'];
const MOST_SCORES = 5;
const SMALL_WORDS = /^(a|an|the|of|in|on|to|and|or|at|by|for)$/i;

const titleCase = (text: string): string =>
  text.replace(/[A-Za-z']+/g, (word, at: number) =>
    at > 0 && SMALL_WORDS.test(word) ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1),
  );

const say = (label: string, text: string, isChip = false): readonly PhoneSaid[] =>
  text ? [{ label, text, isChip }] : [];

function aboutOf(classId: ClassId, { about }: Voice) {
  const answers = about?.answers ?? [];
  const partOf = (part: (typeof answers)[number]['part']) => answers.find(each => each.part === part)?.answer ?? '';
  const learns = partOf('learns');
  return {
    sayName: about?.sayName ?? '',
    note: about?.note ?? '',
    languages: partOf('languages').split(/,\s*/).filter(Boolean),
    learnsBest: learns && `Learns Best ${titleCase(learns)}`,
    about: {
      day: about ? shortDay(dayOfMoment(classId, about.at)) : '',
      said: [
        ...say('Good At', partOf('goodAt')),
        ...say('Hard Right Now', partOf('hard')),
        ...say('Outside School', partOf('outside')),
        ...answers.filter(({ part }) => !part).flatMap(({ question, answer }) => say(question, answer)),
      ],
    },
  };
}

function goalOf(classId: ClassId, { about, checkIn }: Voice): PhoneSaidCard {
  const at = checkIn?.at || about?.at;
  return {
    day: at ? shortDay(dayOfMoment(classId, at)) : '',
    said: [
      ...say('', about?.goal ?? ''),
      ...say('', checkIn?.status ?? '', true),
      ...say('', checkIn?.next ?? ''),
      ...(checkIn?.core ? [{ label: `Core Competency: ${checkIn.core}`, text: checkIn.coreGoal, isChip: false }] : []),
    ],
  };
}

/** What they wrote and each step they chose, a question to a line. */
function saidIn({ parts }: Reflection): readonly PhoneSaid[] {
  return parts.flatMap(({ answers, steps }) => [
    ...answers.flatMap(({ question, answer }) => say(question, answer)),
    ...steps
      .filter(({ step, why }) => step > 0 || why)
      .map(({ name, question, step, why }) => ({
        label: name || question,
        text: [stepName(step) || 'No step', why].filter(Boolean).join('. '),
        isChip: false,
      })),
  ]);
}

function reflectionsOf(classId: ClassId, studentId: StudentId, voice: Voice): PhoneReflections | null {
  const asked = readReflections(classId);
  if (!asked) return null;
  const each = asked.flatMap((one): readonly ReflectionAsked[] => (one.checkIn ? [one, one.checkIn] : [one]));
  return {
    answered: voice.reflections
      .map(one => ({
        id: one.id,
        title: one.title || LABELS.reflection,
        day: shortDay(dayOfMoment(classId, one.at)),
        said: saidIn(one),
      }))
      .filter(({ said }) => said.length),
    waiting: each
      .filter(({ state, answered }) => state !== 'off' && !answered.includes(studentId))
      .map(({ title }) => title || LABELS.reflection),
  };
}

function workOf(classId: ClassId, studentId: StudentId, pieces: readonly StudentPiece[]): readonly PhoneWork[] {
  return newestFirst(pieces).map(piece => {
    const cell = readCellShown(classId, studentId, piece.id);
    return {
      id: piece.id,
      title: piece.title,
      status: piece.status,
      score: scoreLine(piece, cell),
      level: cell.level,
      line: [shortDay(piece.date), piece.category].filter(Boolean).join(' · '),
    };
  });
}

/** With nothing scored: the work there is on it. "2 assessments marked Missing". */
export function unscored(classId: ClassId, id: CompetencyId, pieces: readonly StudentPiece[]): string {
  const on = new Set(readAssessments(classId).flatMap(piece => (piece.competencyIds.includes(id) ? [piece.id] : [])));
  const those = pieces.filter(piece => on.has(piece.id));
  const count = (words: string, isOne: (status: PieceStatus | null) => boolean) => {
    const many = those.filter(({ status }) => isOne(status)).length;
    return many ? [`${counted(many, 'assessment')} ${words}`] : [];
  };
  return [
    ...count('marked Missing', status => status === 'missing'),
    ...count('marked Excused', status => status === 'excused'),
    ...count('assigned but not yet scored', status => status !== 'missing' && status !== 'excused'),
  ].join('\n');
}

function competencyOf(
  classId: ClassId,
  studentId: StudentId,
  standing: CompetencyStanding,
  pieces: readonly StudentPiece[],
): PhoneCompetency {
  const { id, name, now } = standing;
  const { canDo, next, scores } = readCompetencyScores(classId, studentId, id);
  const { way, moved } = movedOf(standing, () => '');
  return {
    id,
    name,
    text: now.text,
    level: now.level,
    nowLabel: canDo && [LABELS.now, now.word].filter(Boolean).join(' · '),
    now: canDo,
    next,
    scores: scores
      .slice(0, MOST_SCORES)
      .reverse()
      .map(({ title, date, score, value, level }) => {
        const word = LEVEL_WORDS[level] ?? '';
        return { title, line: [shortDay(date), word].filter(Boolean).join(' · '), score, value, level, word };
      }),
    said: scores.length ? moved : unscored(classId, id, pieces),
    isWorry: way === 'down' || !scores.length,
  };
}

function foldersOf(classId: ClassId, studentId: StudentId, pieces: readonly StudentPiece[]): readonly PhoneFolder[] {
  const { competencies, folders, loose } = readCompetencyStandings(classId, studentId);
  const rows = competencies.map(one => competencyOf(classId, studentId, one, pieces));
  const folder = (ids: readonly CompetencyId[], name = '', note = '', now?: CompetencyLevel): PhoneFolder => ({
    name,
    note,
    text: now?.text ?? '',
    level: now?.level ?? 0,
    competencies: rows.filter(({ id }) => ids.includes(id)),
  });
  return [
    ...folders.map(({ name, note, now, competencies: ids }) => folder(ids, name, note, now)),
    ...(loose.length ? [folder(loose)] : []),
  ];
}

/** Null once they are not in the class. */
export function readPhoneProfile(classId: ClassId, studentId: StudentId): PhoneProfile | null {
  const student = readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  if (!student) return null;
  const { id, name, shortName, initials, pronouns, flagged, designations } = student;
  const [voice, pieces] = [readVoice(classId, studentId), readPieces(classId, studentId)];
  return {
    id,
    name,
    shortName: shortName || name,
    initials,
    pronouns,
    flagged,
    designations: designations.map(each => `${each.code} ${each.name}`),
    badges: badgesFor(designations),
    ...aboutOf(classId, voice),
    goal: goalOf(classId, voice),
    reflections: reflectionsOf(classId, studentId, voice),
    work: workOf(classId, studentId, pieces),
    missing: pieces.filter(({ status }) => status === 'missing').length,
    folders: foldersOf(classId, studentId, pieces),
  };
}
