// The Overview: the grade and where it is headed, its line over the year, and the student's competencies. It is written to
// the student, so nothing private, no class average and no other student is in it.
import { kept } from '../../../data-api/changes.ts';
import type { CompetencyStanding } from '../../../data-api/competencyLevels.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import { readGradeLine } from '../../../data-api/gradeLine.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import type { StudentOutlook, StudentPiece } from '../../../data-api/studentPieces.ts';
import { readOutlook, readPieces } from '../../../data-api/studentPieces.ts';
import type { LevelShown } from './competencies.ts';
import { badgeOf, movedOf } from './competencies.ts';
import { LABELS } from './labels.ts';
import type { YearChart } from './overYear.ts';
import { chartOf } from './overYear.ts';
import { ranked } from './strongest.ts';
import { counted } from './words.ts';

/** "B" and "78%", or "3.1" and "Proficient". */
interface BigGrade {
  readonly big: string;
  readonly beside: string;
}

interface GradeNow extends BigGrade {
  /** Its colour, 0 for none. */
  readonly level: number;
  /** Under it, in a class that shows both. */
  readonly pill: LevelShown | null;
}

/** With the missing work in: "B → A", and "at your usual level". */
interface GradeWithAll extends BigGrade {
  readonly change: string;
  readonly note: string;
}

interface Missing {
  readonly count: number;
  /** "Costing you 6%". '' when that can't be told. */
  readonly cost: string;
  /** "Each counts as 0 until it’s in." */
  readonly countsAs: string;
  /** "4 of 6 handed in". */
  readonly handedIn: string;
}

export interface CompetencyBar {
  readonly id: CompetencyId;
  readonly name: string;
  readonly text: string;
  readonly word: string;
  readonly level: number;
  readonly way: 'up' | 'down' | 'steady' | 'unknown';
  /** "↓ Down from 4.0". '' when it can't be told. */
  readonly moved: string;
  /** The work it was scored on. */
  readonly pieces: readonly AssessmentId[];
  readonly said: string;
}

/** How many are at one level. */
interface LevelSplit {
  readonly level: number;
  readonly name: string;
  readonly count: number;
}

/** "Strongest", and those that are. */
interface BarGroup {
  readonly name: string;
  readonly bars: readonly CompetencyBar[];
}

export interface YourCompetencies {
  readonly total: number;
  readonly scored: number;
  /** How many are at each level, the highest first, with Not Yet last at 0. None in a Letter class. */
  readonly split: readonly LevelSplit[];
  readonly groups: readonly BarGroup[];
}

export interface Overview {
  /** "No grade yet" is `big` alone. */
  readonly now: GradeNow;
  readonly withAll: GradeWithAll | null;
  /** "Only 2 of 9 pieces are assessed so far.", when that is too few to look ahead. '' when it isn't. */
  readonly tooFew: string;
  readonly missing: Missing;
  /** Null with nothing assessed. */
  readonly chart: YearChart | null;
  /** Null in a class with none. */
  readonly competencies: YourCompetencies | null;
}

function nowOf({ now, level, showsLevel }: StudentOutlook, isKnown: boolean): GradeNow {
  const hasLevel = showsLevel && level.value > 0;
  if (now) {
    return {
      big: now.letter,
      beside: now.percent,
      level: level.level,
      pill: hasLevel ? badgeOf(level) : null,
    };
  }
  if (level.value > 0) return { big: level.text, beside: level.word, level: level.level, pill: null };
  return { big: '', beside: isKnown ? LABELS.noGradeYet : '', level: 0, pill: null };
}

function withAllOf({ now, withAll }: StudentOutlook): Overview['withAll'] {
  if (!withAll) return null;
  const isHigher = withAll.letter !== '' && withAll.letter !== now?.letter;
  return {
    big: withAll.letter,
    beside: withAll.percent,
    change: isHigher ? `${now?.letter ?? ''} → ${withAll.letter}` : '',
    note: isHigher ? LABELS.atUsualLevelAfter : LABELS.atUsualLevel,
  };
}

const missingOf = ({ missing, assigned, handedIn, now, withAll }: StudentOutlook): Missing => ({
  count: missing,
  cost: withAll ? `Costing you ${withAll.cost}%` : '',
  countsAs: now && missing ? (missing === 1 ? LABELS.itCountsAs0 : LABELS.eachCountsAs0) : '',
  handedIn: `${handedIn} of ${assigned} handed in`,
});

function barOf(one: CompetencyStanding, pieces: readonly StudentPiece[]): CompetencyBar {
  const { id, now } = one;
  // In its own words where it has some: this page is written to the student.
  const name = one.wording || one.name;
  const { way, moved } = movedOf(one, () => '');
  const those = pieces.filter(({ competencyIds }) => competencyIds.includes(id)).map(piece => piece.id);
  return {
    id,
    name,
    text: now.text,
    word: now.word,
    level: now.level,
    way,
    moved,
    pieces: those,
    said: `${name}: ${[now.text, now.word].filter(Boolean).join(' ')}${moved && `, ${moved}`}`,
  };
}

/** As many as fit before any can be ranked. */
const FIRST = 6;

function groupsOf(all: readonly CompetencyStanding[], pieces: readonly StudentPiece[]): YourCompetencies['groups'] {
  const { strongest, next } = ranked(all);
  const scored = all.filter(({ now }) => now.value > 0);
  const groups = strongest.length
    ? [
        { name: LABELS.strongest, those: strongest },
        { name: LABELS.focusOnNext, those: next },
      ]
    : [{ name: LABELS.assessedSoFar, those: scored.slice(0, FIRST) }];
  return groups
    .filter(({ those }) => those.length > 0)
    .map(({ name, those }) => ({ name, bars: those.map(one => barOf(one, pieces)) }));
}

/** A class that uses the words says how many are at each. */
function splitOf(all: readonly CompetencyStanding[]): YourCompetencies['split'] {
  const at = [4, 3, 2, 1].flatMap(level => {
    const those = all.filter(({ now }) => now.value > 0 && now.level === level);
    const name = those[0]?.now.word ?? '';
    return name ? [{ level, name, count: those.length }] : [];
  });
  const notYet = all.filter(({ now }) => !(now.value > 0)).length;
  return at.length && notYet ? [...at, { level: 0, name: LABELS.notYetTitle, count: notYet }] : at;
}

/** `whole`: '' unless the class is known to be whole. Until then nothing says there is none. */
export const readOverview = kept((classId: ClassId, studentId: StudentId, whole: 'whole' | ''): Overview => {
  const outlook = readOutlook(classId, studentId);
  const pieces = readPieces(classId, studentId);
  const { competencies } = readCompetencyStandings(classId, studentId);
  return {
    now: nowOf(outlook, Boolean(whole)),
    withAll: withAllOf(outlook),
    tooFew: outlook.isThin
      ? `Only ${outlook.assessed} of ${counted(outlook.assigned, 'piece')} are assessed so far.`
      : '',
    missing: missingOf(outlook),
    chart: chartOf(readGradeLine(classId, studentId), pieces, outlook),
    competencies: competencies.length
      ? {
          total: competencies.length,
          scored: competencies.filter(({ now }) => now.value > 0).length,
          split: splitOf(competencies),
          groups: groupsOf(competencies, pieces),
        }
      : null,
  };
});
