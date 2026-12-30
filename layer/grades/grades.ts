// A class's grades, each worked out once and kept: a competency's level, a student's overall, their course % and letter.
// Every grade a screen shows comes from one of these. When anything of the class changes, open another.
import type { MarkState } from '../change.ts';
import type { AssessmentId, CompetencyId, FolderId, StudentId } from '../ids.ts';
import { levelFrom, levelsFor } from './evidence.ts';
import type { Evidence } from './evidence.ts';
import { isCounted } from './graded-class.ts';
import type { Category, GradedClass, Piece } from './graded-class.ts';
import { readMark } from './marked.ts';
import type { Marked } from './marked.ts';
import { mean, oneDecimal, sum, wholeNumber } from './numbers.ts';
import { levelOn, pointsOn } from './piece.ts';
import type { Points } from './piece.ts';
import { letterOf, pointsPercent } from './scale.ts';

/** What is kept of a class's students. */
export interface Kept {
  readonly mark: (student: StudentId, work: AssessmentId) => MarkState;
  /** The level the teacher set by hand, and the day they did: '' when it isn't known, and then it is in every report. */
  readonly setLevel: (
    student: StudentId,
    competency: CompetencyId,
  ) => { readonly level: number; readonly day: string } | null;
}

/** Which grades are asked for. */
export interface View {
  /** returned: only what students have been given. */
  readonly which: 'all' | 'returned';
  /** As a report on this day has them: the year up to it. Null: up to now. */
  readonly until: string | null;
  /** Missing work read as Excused, for a grade as it would be without it. */
  readonly leftOut?: (student: StudentId, work: AssessmentId) => boolean;
}

export const NOW: View = { which: 'all', until: null };

export interface CourseGrade {
  /** Out of 4. */
  readonly level: number | null;
  /** As it is shown: a whole number, or to one decimal. */
  readonly percent: number | null;
  readonly letter: string | null;
}

/** Works a thing out once for each it is asked about. */
function once<A extends readonly string[], T>(work: (...about: A) => T): (...about: A) => T {
  const had = new Map<string, { readonly is: T }>();
  return (...about) => {
    const key = about.join('/');
    const found = had.get(key) ?? { is: work(...about) };
    had.set(key, found);
    return found.is;
  };
}

/** Whether the course is over, so that a failing grade is F: its last report is out, or is the one asked for. */
function isOver({ terms, today }: GradedClass, { until }: View): boolean {
  const ends = terms.at(-1)?.ends;
  return Boolean(ends) && (until === ends || today >= (ends ?? ''));
}

const levelsOnly = (levels: readonly number[]): readonly number[] => levels.filter(level => level > 0);

export class Grades {
  readonly of: GradedClass;
  readonly view: View;
  /** The work these grades are of. */
  readonly work: readonly Piece[];
  readonly isOver: boolean;
  readonly #kept: Kept;
  readonly #marks = new Map<string, Marked>();

  constructor(of: GradedClass, kept: Kept, view: View) {
    this.of = of;
    this.view = view;
    this.#kept = kept;
    this.isOver = isOver(of, view);
    this.work = of.work.filter(({ isDraft, date }) => !isDraft && (view.until === null || date <= view.until));
  }

  /** The same class and marks, seen another way or with other settings. */
  as = (view: Partial<View>, settings: Partial<GradedClass> = {}): Grades =>
    new Grades({ ...this.of, ...settings }, this.#kept, { ...this.view, ...view });

  mark(student: StudentId, piece: Piece): Marked {
    const key = `${student}/${piece.id}`;
    const had = this.#marks.get(key);
    if (had) return had;
    const mark = readMark(piece, this.#kept.mark(student, piece.id), this.view.which, this.of.today);
    const isLeftOut = mark.status === 'missing' && this.view.leftOut?.(student, piece.id);
    const read = isLeftOut ? { ...mark, status: 'excused' as const } : mark;
    this.#marks.set(key, read);
    return read;
  }

  /** One piece's level. Null: it counts for nothing, or has no grade. Missing is 0. */
  levelOn = (student: StudentId, piece: Piece): number | null =>
    levelOn(piece, this.mark(student, piece), this.of.scale);

  /** One piece's points in the course %. Null: it counts for nothing, or has no grade. */
  pointsOn = (student: StudentId, piece: Piece): Points | null =>
    pointsOn(piece, this.mark(student, piece), this.of.scale);

  /** The mean level on some work, each piece counted its Factor times. Missing work is no evidence, except in a Letter
      class, where it is a 0 as it is in the %. */
  levelOf(student: StudentId, work: readonly Piece[]): number | null {
    const levels = work.flatMap(piece => {
      if (this.of.style !== 'letter' && this.mark(student, piece).status === 'missing') return [];
      const level = this.levelOn(student, piece);
      return level === null ? [] : [{ level, factor: piece.factor }];
    });
    return levels.length
      ? sum(levels.map(({ level, factor }) => level * factor)) / sum(levels.map(({ factor }) => factor))
      : null;
  }

  /** The % on some work: points earned over points possible, each piece's times its Factor, or each piece's own % averaged. */
  percentOf(student: StudentId, work: readonly Piece[], counting: Category['counting'] = 'points'): number | null {
    const counted = work.flatMap(piece => {
      const points = this.pointsOn(student, piece);
      if (!points) return [];
      const times = counting === 'points' ? piece.factor : piece.factor / points.possible;
      return [{ earned: points.earned * times, possible: points.possible * times }];
    });
    const possible = sum(counted.map(each => each.possible));
    return possible > 0 ? pointsPercent(sum(counted.map(each => each.earned)), possible) : null;
  }

  /** As the class shows a %: a whole number, or to one decimal. */
  shown = (percent: number): number => (this.of.isWholePercent ? wholeNumber(percent) : oneDecimal(percent));

  letter = (shown: number): string => letterOf(shown, this.isOver);

  readonly course = once((student: StudentId): CourseGrade => {
    const { level, percent } = this.#courseGrade(student);
    const shown = percent === null ? null : this.shown(percent);
    return { level, percent: shown, letter: shown === null ? null : this.letter(shown) };
  });

  #courseGrade(student: StudentId): { readonly level: number | null; readonly percent: number | null } {
    const { categories } = this.of;
    if (!categories.length)
      return { level: this.levelOf(student, this.work), percent: this.percentOf(student, this.work) };
    const each = categories.map(({ id, weight, counting }) => {
      const work = this.work.filter(({ category }) => category === id);
      return { weight, level: this.levelOf(student, work), percent: this.percentOf(student, work, counting) };
    });
    // A category with nothing graded in it leaves its weight to the others.
    const together = (part: 'level' | 'percent'): number | null => {
      const graded = each.flatMap(({ weight, [part]: value }) => (value === null ? [] : [{ weight, value }]));
      const weights = sum(graded.map(({ weight }) => weight));
      return weights > 0 ? sum(graded.map(({ weight, value }) => weight * value)) / weights : null;
    };
    return { level: together('level'), percent: together('percent') };
  }

  /** What says something of a competency, the oldest first, work that counts toward no grade too. */
  readonly evidence = once((student: StudentId, competency: CompetencyId): readonly Evidence[] =>
    this.work
      .flatMap(piece => {
        const marked = this.mark(student, piece);
        const levels = levelsFor(piece, marked, competency, this.of.scale);
        return levels.map(level => ({ ...level, piece, day: marked.day }));
      })
      .sort((one, other) => (one.day < other.day ? -1 : one.day > other.day ? 1 : 0)),
  );

  countedEvidence = (student: StudentId, competency: CompetencyId): readonly Evidence[] =>
    this.evidence(student, competency).filter(({ piece }) => isCounted(piece, this.of));

  /** The level the evidence gives, whatever the teacher set by hand. 0: there is none. */
  readonly workedOut = once((student: StudentId, competency: CompetencyId): number =>
    levelFrom(this.countedEvidence(student, competency), this.of),
  );

  /** Set by hand by the day these grades are of. */
  setByHand(student: StudentId, competency: CompetencyId): number | null {
    const { until } = this.view;
    const set = this.#kept.setLevel(student, competency);
    return set && set.level > 0 && (until === null || set.day <= until) ? set.level : null;
  }

  /** 0: there is none. */
  competency = (student: StudentId, competency: CompetencyId): number =>
    this.setByHand(student, competency) ?? this.workedOut(student, competency);

  folder = (student: StudentId, folder: FolderId): number =>
    mean(
      levelsOnly(
        this.of.competencies.filter(each => each.folder === folder).map(({ id }) => this.competency(student, id)),
      ),
    ) ?? 0;

  /** 0: there is none. */
  readonly overall = once((student: StudentId): number =>
    this.rollUp(competency => this.competency(student, competency)),
  );

  /** One level from one for each competency: a folder that counts as one is averaged first. 0 is no level. */
  rollUp(levelOf: (competency: CompetencyId) => number): number {
    const { competencies, folders, foldersAsOne, coursesEqual } = this.of;
    const ones = new Set(foldersAsOne ? folders.filter(({ isOne }) => isOne).map(({ id }) => id) : []);
    const together = (some: GradedClass['competencies']): number => {
      const groups = new Map<string, number[]>();
      for (const { id, folder } of some) {
        const group = folder && ones.has(folder) ? folder : id;
        groups.set(group, [...(groups.get(group) ?? []), levelOf(id)]);
      }
      const levels = [...groups.values()].map(group => mean(levelsOnly(group)) ?? 0);
      return mean(levelsOnly(levels)) ?? 0;
    };
    const courses = new Set(competencies.flatMap(({ course }) => course ?? []));
    if (!coursesEqual || courses.size < 2) return together(competencies);
    return mean(levelsOnly([...courses].map(id => together(competencies.filter(({ course }) => course === id))))) ?? 0;
  }
}

export const openGrades = (of: GradedClass, kept: Kept, view: View = NOW): Grades => new Grades(of, kept, view);
