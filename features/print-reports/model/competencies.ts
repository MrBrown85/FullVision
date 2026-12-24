// The Proficiency part's rows: each competency or folder with where it stood before, where it stands Now, the Change and
// the work it rests on, and the Overall. facts.ts has the two lines under them.
import type { AssessmentId, CompetencyId, FolderId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportCompetency, ReportFolder } from '../../../data-api/reportCard.ts';
import type { CompetencyChoices } from './choices.ts';
import { LABELS } from './labels.ts';

export interface StandingRow {
  /** One of the two: a competency's row, or a folder's own. */
  readonly competencyId: CompetencyId | null;
  readonly folderId: FolderId | null;
  readonly name: string;
  /** "3 competencies", on a folder's one row. */
  readonly count: string;
  readonly before: string;
  readonly now: string;
  readonly change: string;
  /** Each piece once, however many of its competencies it scored. */
  readonly pieces: number;
}

interface StandingGroup {
  /** '' for rows with none over them. */
  readonly heading: string;
  readonly rows: readonly StandingRow[];
}

export interface StandingTable {
  /** Group when every row is a folder's, else Competency. */
  readonly nameTitle: string;
  /** "Report 1", or "Start of Term". */
  readonly beforeTitle: string;
  readonly hasChange: boolean;
  readonly hasPieces: boolean;
  /** Null when it is left out. */
  readonly overall: StandingRow | null;
  readonly groups: readonly StandingGroup[];
}

export type StandingOf = ReportCompetency | ReportFolder;

/** The work a row rests on, each piece once. */
export const workUnder = (rows: readonly StandingOf[]): readonly AssessmentId[] => [
  ...new Set(
    rows
      .flatMap(row => ('competencies' in row ? row.competencies : [row]))
      .flatMap(({ marks }) => marks.map(({ id }) => id)),
  ),
];

/** By what is printed, ties in the class's order, no evidence last. */
const lowestFirst = (rows: readonly StandingOf[]): readonly StandingOf[] =>
  [...rows].sort((a, b) => (a.sortsBy ?? Infinity) - (b.sortsBy ?? Infinity) || 0);

/** A Letter class prints its percent, its word or both, and never neither. In any other the figure starts with the word. */
function levelSaid(isLetter: boolean, { percent, word: hasWord }: CompetencyChoices, figure: string, word: string) {
  if (!isLetter) return (!percent && word) || figure || '—';
  if (!figure || !hasWord) return figure || '—';
  return percent ? `${figure} ${word}` : word;
}

function rowOf(card: ReportCard, row: StandingOf, choices: CompetencyChoices): StandingRow {
  const say = (figure: string, word: string) => levelSaid(card.gradingStyle === 'letter', choices, figure, word);
  const shown = {
    name: row.name,
    before: say(row.before, row.beforeWord),
    now: say(row.now, row.word),
    change: row.change,
    pieces: workUnder([row]).length,
  };
  if (!('competencies' in row)) return { ...shown, competencyId: row.id, folderId: null, count: '' };
  const size = row.competencies.length;
  return {
    ...shown,
    competencyId: null,
    folderId: row.id,
    count: `${size} competenc${size === 1 ? 'y' : 'ies'}`,
  };
}

function groupOf(
  card: ReportCard,
  heading: string,
  all: readonly StandingOf[],
  choices: CompetencyChoices,
): StandingGroup {
  const rows = (choices.order === 'lowest first' ? lowestFirst(all) : all).map(row => rowOf(card, row, choices));
  const isLeftOff = ({ competencyId, folderId }: StandingRow) =>
    (competencyId !== null && choices.leftOff.includes(competencyId)) ||
    (folderId !== null && choices.foldersLeftOff.includes(folderId));
  return { heading, rows: rows.filter(row => !isLeftOff(row)) };
}

/** What prints as rows, before any is left off, in the class's order. */
export function standingsShown(card: ReportCard, choices: CompetencyChoices): readonly StandingOf[] {
  const { folders, loose } = listed(card, choices);
  return [
    ...folders.flatMap((folder): readonly StandingOf[] => (isOneRow(folder, choices) ? [folder] : folder.competencies)),
    ...loose,
  ];
}

const isOneRow = ({ countsAsOne }: ReportFolder, { rows }: CompetencyChoices): boolean =>
  rows === 'folders' || (rows === 'as graded' && countsAsOne);

function listed(card: ReportCard, choices: CompetencyChoices) {
  const isListed = ({ sortsBy }: StandingOf) => choices.withNoEvidence || sortsBy !== null;
  const folders = card.folders
    .map(folder => ({ ...folder, competencies: folder.competencies.filter(isListed) }))
    .filter(({ competencies }) => competencies.length);
  return { folders, loose: card.loose.filter(isListed) };
}

const overallRow = (card: ReportCard, rows: readonly StandingOf[]): StandingRow => ({
  competencyId: null,
  folderId: null,
  name: LABELS.overall,
  count: '',
  before: card.overallBefore.before || '—',
  now: card.overall || '—',
  change: card.overallBefore.change,
  pieces: workUnder(rows).length,
});

/** Null when there is no row to print. Leaving a row off never changes Overall. */
export function standingTable(card: ReportCard, choices: CompetencyChoices): StandingTable | null {
  const { folders, loose } = listed(card, choices);
  if (!folders.length && !loose.length) return null;

  const groups: StandingGroup[] = [];
  let oneRowEach: ReportFolder[] = []; // folders on one row, side by side: they are put in order together
  const endRun = () => {
    if (oneRowEach.length) groups.push(groupOf(card, '', oneRowEach, choices));
    oneRowEach = [];
  };
  let isAllFolders = card.folders.length > 0 && !loose.length;
  for (const folder of folders) {
    if (isOneRow(folder, choices)) oneRowEach.push(folder);
    else {
      endRun();
      isAllFolders = false;
      groups.push(groupOf(card, folder.name, folder.competencies, choices));
    }
  }
  endRun();
  if (loose.length) groups.push(groupOf(card, card.folders.length ? LABELS.otherCompetencies : '', loose, choices));
  return {
    nameTitle: isAllFolders ? LABELS.group : LABELS.competency,
    beforeTitle: card.beforeTitle,
    hasChange: choices.change,
    hasPieces: choices.pieces,
    overall: choices.overall ? overallRow(card, [...folders, ...loose]) : null,
    groups: groups.filter(({ rows }) => rows.length),
  };
}
