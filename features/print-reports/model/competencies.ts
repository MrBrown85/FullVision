// The Proficiency part's rows: each competency or folder with where it stands Now, and the Overall. Not built yet: the
// earlier column (Start of Term, or the last report's), Change, Pieces of Work, and the Strongest Now and Next Focus lines.
import type { CompetencyId, FolderId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportCompetency, ReportFolder } from '../../../data-api/reportCard.ts';
import type { CompetencyChoices } from './choices.ts';
import { LABELS } from './labels.ts';

interface StandingRow {
  /** One of the two: a competency's row, or a folder's own. */
  readonly competencyId: CompetencyId | null;
  readonly folderId: FolderId | null;
  readonly name: string;
  /** "3 competencies", on a folder's one row. */
  readonly count: string;
  readonly now: string;
}

interface StandingGroup {
  /** '' for rows with none over them. */
  readonly heading: string;
  readonly rows: readonly StandingRow[];
}

export interface StandingTable {
  /** Group when every row is a folder's, else Competency. */
  readonly nameTitle: string;
  /** Null when it is left out. */
  readonly overall: string | null;
  readonly groups: readonly StandingGroup[];
}

type Standing = ReportCompetency | ReportFolder;

/** By what is printed, ties in the class's order, no evidence last. */
const lowestFirst = (rows: readonly Standing[]): readonly Standing[] =>
  [...rows].sort((a, b) => (a.sortsBy ?? Infinity) - (b.sortsBy ?? Infinity) || 0);

function rowOf(row: Standing, choices: CompetencyChoices): StandingRow {
  const isPlain = !choices.percent && row.word;
  const shown = { name: row.name, now: (isPlain ? row.word : row.now) || '—' };
  if (!('competencies' in row)) return { ...shown, competencyId: row.id, folderId: null, count: '' };
  const size = row.competencies.length;
  return {
    ...shown,
    competencyId: null,
    folderId: row.id,
    count: `${size} competenc${size === 1 ? 'y' : 'ies'}`,
  };
}

function groupOf(heading: string, all: readonly Standing[], choices: CompetencyChoices): StandingGroup {
  const rows = (choices.order === 'lowest first' ? lowestFirst(all) : all).map(row => rowOf(row, choices));
  const isLeftOff = ({ competencyId, folderId }: StandingRow) =>
    (competencyId !== null && choices.leftOff.includes(competencyId)) ||
    (folderId !== null && choices.foldersLeftOff.includes(folderId));
  return { heading, rows: rows.filter(row => !isLeftOff(row)) };
}

/** Null when there is no row to print. Leaving a row off never changes Overall. */
export function standingTable(card: ReportCard, choices: CompetencyChoices): StandingTable | null {
  const isListed = ({ sortsBy }: Standing) => choices.withNoEvidence || sortsBy !== null;
  const folders = card.folders
    .map(folder => ({ ...folder, competencies: folder.competencies.filter(isListed) }))
    .filter(({ competencies }) => competencies.length);
  const loose = card.loose.filter(isListed);
  if (!folders.length && !loose.length) return null;

  const groups: StandingGroup[] = [];
  let oneRowEach: ReportFolder[] = []; // folders on one row, side by side: they are put in order together
  const endRun = () => {
    if (oneRowEach.length) groups.push(groupOf('', oneRowEach, choices));
    oneRowEach = [];
  };
  let isAllFolders = card.folders.length > 0 && !loose.length;
  for (const folder of folders) {
    if (choices.rows === 'folders' || (choices.rows === 'as graded' && folder.countsAsOne)) oneRowEach.push(folder);
    else {
      endRun();
      isAllFolders = false;
      groups.push(groupOf(folder.name, folder.competencies, choices));
    }
  }
  endRun();
  if (loose.length) groups.push(groupOf(card.folders.length ? LABELS.otherCompetencies : '', loose, choices));
  return {
    nameTitle: isAllFolders ? LABELS.group : LABELS.competency,
    overall: choices.overall ? card.overall || '—' : null,
    groups: groups.filter(({ rows }) => rows.length),
  };
}
