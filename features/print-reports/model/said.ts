// The parts that say something besides a list of grades: one competency followed, next steps, attendance, work habits,
// the student's own words, and the note home. Every mark in them is one the report card gives.
import type { ReportCard, ReportCompetency, ReportWork } from '../../../data-api/reportCard.ts';
import type { ReportSaid } from '../../../data-api/reportSaid.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import { monthDay, weekdayOf } from './dates.ts';
import { markText } from './facts.ts';
import type { Words } from './wording.ts';
import { firstWords } from './wording.ts';
import { chosen, isChosen } from './setup.ts';

/** What a line is about, and what it says. */
export interface Line {
  readonly name: string;
  readonly words: string;
  /** Under it, smaller. */
  readonly note: string;
}

interface Area {
  readonly competency: ReportCompetency;
  /** Why it is the one: "Focus area". */
  readonly why: string;
}

const assessed = (card: ReportCard): readonly ReportCompetency[] =>
  [...card.folders.flatMap(({ competencies }) => competencies), ...card.loose].filter(
    ({ sortsBy }) => sortsBy !== null,
  );

/** The first of those that stand the same, in the class's order. */
const lowestOf = (all: readonly ReportCompetency[]): ReportCompetency | undefined =>
  [...all].sort((a, b) => (a.ranksBy ?? 0) - (b.ranksBy ?? 0))[0];

/** The one picked in Write Comments. With none picked, the one that changed most, or the lowest when none changed. */
function areaOf(card: ReportCard, said: ReportSaid, which: 'focus' | 'lowest' | 'highest'): Area | null {
  const all = assessed(card);
  if (which === 'focus') {
    const picked = all.find(({ id }) => id === said.focus);
    if (picked) return { competency: picked, why: 'Focus area' };
    const found = all.find(({ id }) => id === card.focus?.id);
    const why = card.focus?.isBiggestChange ? 'Focus area (biggest change)' : 'Focus area (lowest now)';
    return found ? { competency: found, why } : null;
  }
  const [first] = [...all].sort((a, b) => (b.ranksBy ?? 0) - (a.ranksBy ?? 0));
  const competency = which === 'highest' ? first : lowestOf(all);
  return competency ? { competency, why: which === 'highest' ? 'Highest now' : 'Lowest now' } : null;
}

/** A competency's marks with the piece each is on, oldest first. */
const marksOn = (card: ReportCard, { marks }: ReportCompetency) =>
  marks.flatMap(mark => {
    const piece = [...card.work, ...card.benchmarks].find(({ id }) => id === mark.id);
    return piece ? [{ piece, mark: markText(card, mark) }] : [];
  });

const pieceWords = ({ title, day }: Pick<ReportWork, 'title' | 'day'>) =>
  [title, monthDay(day)].filter(Boolean).join(', ');

/** Null when there is nothing to go on. */
export function nextSteps(card: ReportCard, said: ReportSaid, setup: SavedSetup): readonly Line[] | null {
  const focus = areaOf(card, said, 'focus')?.competency;
  if (!focus) return null;
  const second =
    chosen(setup, 'next-steps', 'areas') === 'two'
      ? lowestOf(assessed(card).filter(each => each !== focus))
      : undefined;
  return [focus, ...(second ? [second] : [])].map(competency => {
    const latest = isChosen(setup, 'next-steps', 'latest') ? marksOn(card, competency).at(-1) : undefined;
    return {
      name: competency.name,
      words: competency.iCan ? `“${competency.iCan}”` : 'Keep building on this competency.',
      note: latest ? `Latest: ${[pieceWords(latest.piece), latest.mark].filter(Boolean).join(' · ')}` : '',
    };
  });
}

export interface Progress {
  readonly name: string;
  readonly why: string;
  readonly facts: readonly Line[];
  /** Every score this term. */
  readonly scores: readonly { readonly day: string; readonly title: string; readonly mark: string }[];
}

export function progress(card: ReportCard, said: ReportSaid, setup: SavedSetup): Progress | null {
  const isOn = (option: string) => isChosen(setup, 'progress', option);
  const which = chosen(setup, 'progress', 'area');
  const found = areaOf(card, said, which === 'lowest' || which === 'highest' ? which : 'focus');
  if (!found) return null;
  const { area, now, iCan, name } = found.competency;
  const work = marksOn(card, found.competency).filter(({ piece }) => piece.isThisTerm);
  const best = bestOf(found.competency, work);
  const latest = work.at(-1);
  const since = area.isSinceReport ? `since ${area.title}` : 'this term';
  const line = (title: string, words: string, note = ''): Line => ({ name: title, words, note });
  const facts = [
    ...(isOn('startNow')
      ? [
          line(area.isSinceReport ? area.title : 'Start of term', area.before),
          line('Now', now, `(${area.change} ${since})`),
        ]
      : []),
    ...(isOn('best') && best ? [line('Best', best)] : []),
    ...(isOn('latest') && latest ? [line('Latest', [pieceWords(latest.piece), latest.mark].join(' · '))] : []),
    ...(isOn('toward') && iCan ? [line('Working toward', `“${iCan}”`)] : []),
  ];
  const scores = isOn('list')
    ? work.map(({ piece, mark }) => ({ day: monthDay(piece.day), title: piece.title, mark }))
    : [];
  return facts.length || scores.length ? { name, why: found.why, facts, scores } : null;
}

/** The best this term by their mark on this competency: two at most, that print the one mark. */
function bestOf({ bestFirst }: ReportCompetency, work: ReturnType<typeof marksOn>): string {
  const ordered = bestFirst.flatMap(id => work.find(({ piece }) => piece.id === id) ?? []);
  const named = ordered.filter(({ mark }) => mark === ordered[0]?.mark).slice(0, 2);
  return named.length ? [...named.map(({ piece }) => pieceWords(piece)), named[0]?.mark].join(' · ') : '';
}

export interface AttendanceLine {
  readonly counts: readonly { readonly name: string; readonly count: string }[];
  /** "This Term" or "Year to Date". */
  readonly when: string;
}

export function attendance({ attendance: read }: ReportSaid, setup: SavedSetup): AttendanceLine | null {
  if (!read) return null;
  const isYear = chosen(setup, 'term-attendance', 'period') === 'year' || !read.isTermKnown;
  const count = (year: number | null, term: number | null) => String((isYear ? year : term) ?? '—');
  return {
    counts: [
      { name: 'Classes Absent', count: count(read.absent, read.absentThisTerm) },
      ...(isChosen(setup, 'term-attendance', 'late')
        ? [{ name: 'Times Late', count: count(read.late, read.lateThisTerm) }]
        : []),
    ],
    when: isYear ? 'Year to Date' : 'This Term',
  };
}

export const HABIT_SCALE = ['Rarely', 'Sometimes', 'Usually', 'Consistently'] as const;
const NOT_SEEN = 5;
/** What each habit means, for a family. */
const HABITS: Readonly<Record<string, string>> = {
  completes: 'Hands in assignments complete and on time, and finishes class work.',
  ready: 'Brings materials, starts without a reminder, and stays on task.',
  others: 'Listens, does a fair share in groups, and helps others who are stuck.',
  part: 'Asks questions, adds to discussions, and joins in activities.',
  feedback: 'Revises work after feedback, keeps going, and asks for help.',
  devices: 'Phone away when asked; devices for learning, not distraction.',
};

export interface HabitTable {
  readonly rows: readonly {
    readonly key: string;
    readonly name: string;
    readonly about: string;
    /** "Usually", or "—" for one not rated. */
    readonly rating: string;
  }[];
  /** Circles for the student to fill in. */
  readonly hasCircles: boolean;
  readonly hasKey: boolean;
}

export function habitTable({ habits }: ReportSaid, setup: SavedSetup): HabitTable | null {
  const isOn = (option: string) => isChosen(setup, 'learner-dimensions', option);
  const hasCircles = isOn('student');
  const wordOf = (rating: number | null) => (rating ? HABIT_SCALE[rating - 1] : undefined);
  if (!hasCircles && !habits.some(({ rating }) => wordOf(rating))) return null;
  const shown = habits.filter(({ rating }) => wordOf(rating) || hasCircles || (!isOn('rated') && rating !== NOT_SEEN));
  return {
    rows: shown.map(({ key, name, rating }) => ({
      key,
      name,
      about: isOn('desc') ? (HABITS[key] ?? '') : '',
      rating: wordOf(rating) ?? '—',
    })),
    hasCircles,
    hasKey: isOn('scale'),
  };
}

export interface OwnWords {
  /** "In Ava's own words, November Reflection and Goal Check-In" */
  readonly from: string;
  readonly core: readonly Line[];
  readonly goal: readonly (Line & { readonly isStrong: boolean })[];
}

const quoted = (words: string) => `“${words.replace(/^[“"]|[”"]$/g, '')}”`;

/** `called`: the student's first name, as the letterhead has it. Null when the student wrote none of it. */
export function ownWords({ student }: ReportSaid, called: string, setup: SavedSetup): OwnWords | null {
  const core = student.core.map(({ competency, why }) => ({ name: competency, words: quoted(why), note: '' }));
  const goal = isChosen(setup, 'self-assessment', 'goal')
    ? [
        { name: 'My goal', words: student.goal && quoted(student.goal), note: '', isStrong: true },
        { name: "How it's going", words: student.howItIsGoing, note: '', isStrong: false },
        { name: "What I'll do next", words: student.next && quoted(student.next), note: '', isStrong: false },
      ].filter(({ words }) => words)
    : [];
  if (!core.length && !goal.length) return null;
  const from = [...(core.length ? [student.coreFrom] : []), ...(goal.length ? [student.goalFrom] : [])];
  return { from: `In ${called}'s own words, ${[...new Set(from)].join(' and ')}`, core, goal };
}

/** The instruction of a reflection or the note home, with the names and the day filled in. */
export function filledIn(text: string, called: string, teacher: string, day: string): string {
  return text.replaceAll('{name}', called).replaceAll('{teacher}', teacher).replaceAll('{date}', day);
}

/** The Response's instruction. With a day to return it by, FullVision's own says so, and a class's own that has no place
 * for the day gets a sentence after it. */
export function responseIntro(words: Words, due: string, teacher: string): string {
  if (!due) return words.intro.replace(/\s*\bby \{date\}/g, '');
  if (words.intro === firstWords('parent-response').intro)
    return `Please review this report with your child and return this section to ${teacher ? '{teacher}' : 'the school'} by {date}.`;
  return words.intro.includes('{date}') ? words.intro : `${words.intro} Please return it by {date}.`.trim();
}

/** "Friday, December 4", '' for no day. */
export const dueDay = (day: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? weekdayOf(day) : '');
