// Where one student stands in each competency: the level now, how it has moved, and what it rests on. Every level is
// shared/calc.ts's. Observations are counted only: no words of one leave here.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { toCompetencyId } from './ids.ts';
import './layer.ts';
import { notesOf } from './studentPage.ts';
import {
  describeCalcMethod,
  folderAverageNote,
  formatLevel,
  getGroupProficiency,
  getSectionOverride,
  getSectionProficiency,
  getTagScores,
  levelWord,
  pieceTotal,
  roundLevel,
  startAndNow,
} from '../shared/calc.ts';
import { formatPoints, formatScoreLevel, isCompletionScored, isPointsScored } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getGroupedSections, getSections } from '../shared/data-learning-map.ts';
import { _dayNum, formatDate } from '../shared/data-utilities.ts';

/** A level as the class shows it. */
export interface CompetencyLevel {
  /** To place it on a scale and put it in order, never to show. 0 for none. */
  readonly value: number;
  /** The level it rounds to, 0 to 4. */
  readonly level: number;
  /** "2.8", "2.8 · 70%" or "70%"; "—" for none. */
  readonly text: string;
  /** "Proficient". '' in a Letter class, and for none. */
  readonly word: string;
}

interface LatestScore {
  /** "3−" or "8/10". */
  readonly score: string;
  /** '' when the work is gone. */
  readonly title: string;
  /** "Oct 1", '' when undated. */
  readonly day: string;
}

export interface CompetencyStanding {
  readonly id: CompetencyId;
  readonly name: string;
  /** Where there is little room. */
  readonly shortName: string;
  /** What it asks for, in its own words. '' when that only repeats the name. */
  readonly wording: string;
  /** Whether it has any wording. One with none can't be scored, so there is nothing to open. */
  readonly hasWording: boolean;
  readonly now: CompetencyLevel;
  /** The first four weeks' average, and the last four's. Null with fewer than two scores two weeks apart. */
  readonly moved: { readonly from: CompetencyLevel; readonly to: CompetencyLevel } | null;
  readonly scores: number;
  readonly observations: number;
  readonly latest: LatestScore | null;
  /** The teacher set the level by hand. */
  readonly isOverridden: boolean;
}

interface FolderStanding {
  readonly name: string;
  readonly now: CompetencyLevel;
  /** "Each competency counts on its own.", or '' where the folder counts as one. */
  readonly note: string;
  readonly competencies: readonly CompetencyId[];
}

export interface CompetencyStandings {
  /** "Average of all scores": how the class works a level out. */
  readonly method: string;
  /** In the learning map's order. */
  readonly competencies: readonly CompetencyStanding[];
  /** Only folders with something in them. */
  readonly folders: readonly FolderStanding[];
  /** The competencies in no folder. */
  readonly loose: readonly CompetencyId[];
}

type Entry = ReturnType<typeof fieldsOf>;

export const levelOf = (classId: ClassId, value: number): CompetencyLevel => ({
  value,
  level: value > 0 ? roundLevel(value) : 0,
  text: formatLevel(classId, value),
  word: textOf(levelWord(classId, value)),
});

/** One score as teachers write it: 3+, or 8/10. */
function scoreOf({ rawPoints, outOf, level, score, mod }: Entry, piece: unknown): string {
  const work = fieldsOf(piece);
  if (isPointsScored(work) && !isCompletionScored(work) && numberOf(rawPoints) !== null)
    return `${formatPoints(rawPoints)}/${formatPoints(outOf || pieceTotal(work) || 100)}`;
  const given = numberOf(level) ?? numberOf(score) ?? 0;
  return formatScoreLevel(given, mod) || String(given);
}

function latestOf(classId: ClassId, last: Entry | undefined): LatestScore | null {
  if (!last) return null;
  const piece = listOf(getAssessments(classId)).find(row => fieldsOf(row)['id'] === last['assessmentId']);
  return {
    score: scoreOf(last, piece),
    title: textOf(fieldsOf(piece)['title']),
    day: formatDate(textOf(last['date'])).replace(/, \d{4}$/, ''),
  };
}

/** Where a run of scores began, and where it is now. */
export function movedOver(classId: ClassId, entries: readonly Entry[]): CompetencyStanding['moved'] {
  const scores = entries.map(({ date, score }) => ({ t: _dayNum(textOf(date)), v: numberOf(score) ?? 0 }));
  const run = startAndNow(scores.filter(({ t }) => !Number.isNaN(t))); // an undated one has no place in time
  return run && { from: levelOf(classId, run.start), to: levelOf(classId, run.now) };
}

/** The scores that count toward one line of the learning map, the oldest first. */
export const entriesOn = (classId: ClassId, studentId: StudentId, lineId: string): readonly Entry[] =>
  listOf(getTagScores(classId, studentId, lineId))
    .map(fieldsOf)
    .filter(({ score }) => Number(score) > 0)
    .sort((a, b) => textOf(a['date']).localeCompare(textOf(b['date'])));

function standingOf(classId: ClassId, studentId: StudentId, section: unknown): CompetencyStanding {
  const { id, name, shortName, tags } = fieldsOf(section);
  const { id: tagId, label } = fieldsOf(listOf(tags)[0]);
  const [sectionId, tag] = [textOf(id), textOf(tagId)];
  const entries = tag ? entriesOn(classId, studentId, tag) : [];
  const about = notesOf(classId, studentId).filter(note => tag && note['competencyId'] === tag);
  return {
    id: toCompetencyId(sectionId),
    name: textOf(name),
    shortName: textOf(shortName) || textOf(name),
    wording: label === name ? '' : textOf(label),
    hasWording: tag !== '',
    now: levelOf(classId, getSectionProficiency(classId, studentId, sectionId)),
    moved: movedOver(classId, entries),
    scores: entries.length,
    observations: about.length,
    latest: latestOf(classId, entries.at(-1)),
    isOverridden: getSectionOverride(classId, studentId, sectionId) !== null,
  };
}

const idsOf = (sections: unknown) => listOf(sections).map(row => toCompetencyId(fieldsOf(row)['id']));

export const readCompetencyStandings = kept((classId: ClassId, studentId: StudentId): CompetencyStandings => {
  const { groups, ungrouped } = fieldsOf(getGroupedSections(classId));
  return {
    method: describeCalcMethod(classId),
    competencies: listOf(getSections(classId)).map(section => standingOf(classId, studentId, section)),
    folders: listOf(groups)
      .map(fieldsOf)
      .filter(({ sections }) => listOf(sections).length)
      .map(({ group, sections }) => {
        const { id, name } = fieldsOf(group);
        return {
          name: textOf(name),
          now: levelOf(classId, getGroupProficiency(classId, studentId, textOf(id))),
          note: folderAverageNote(classId, textOf(id)),
          competencies: idsOf(sections),
        };
      }),
    loose: idsOf(ungrouped),
  };
});
