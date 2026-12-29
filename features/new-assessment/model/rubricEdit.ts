// Writing a rubric: each change to it, whole in and whole out. It is saved only when the teacher says so.
import type { CheckId, LinkedTagId, RowId } from '../../../data-api/ids.ts';
import { toRowId } from '../../../data-api/ids.ts';
import type { RubricRow, RubricStyle, WholeRubric } from '../../../data-api/wholeRubric.ts';
import { MOST_COMMENTS, newBoxId, newRowId, newRubricId } from '../../../data-api/wholeRubric.ts';
import { isSame } from '../../../data-api/same.ts';
import { countOf, LABELS } from './labels.ts';
import { MOVES_GRADES } from './questions.ts';

export const STYLES: readonly { readonly id: RubricStyle; readonly name: string }[] = [
  { id: 'standard', name: 'Standard' },
  { id: 'advanced', name: 'Advanced' },
  { id: 'single_point', name: 'Single-Point' },
];

/** In the editor's window, how a style is scored. '' for Standard. */
export const STYLE_HINTS: Readonly<Record<RubricStyle, string>> = {
  standard: '',
  advanced:
    'Each level has a descriptor and checkboxes. When scoring, ticking boxes suggests the level: the highest level whose boxes are all ticked. You can always pick a different level.',
  single_point:
    'Write only what meeting the standard looks like. When scoring, you pick a level and can note what to work on and where the student went beyond.',
};

const newRow = (count: number): RubricRow => ({
  id: newRowId(),
  name: `Criterion ${count}`,
  tagIds: [],
  words: { 4: '', 3: '', 2: '', 1: '' },
  weight: 1,
  points: null,
  boxes: [],
  comments: [],
  isEach: false,
});

export const newRubric = (): WholeRubric => ({
  id: newRubricId(),
  name: '',
  style: 'standard',
  levels: null,
  tagIds: [],
  rows: [newRow(1)],
  comments: [],
  copyGroup: '',
});

/** What was typed stays at every level, though Single-Point shows only Proficient. Its own levels go with it: it states
    one standard. */
export const withStyle = (rubric: WholeRubric, style: RubricStyle): WholeRubric => ({
  ...rubric,
  style,
  levels: style === 'single_point' ? null : rubric.levels,
});

export const withRow = (rubric: WholeRubric, id: RowId, change: (row: RubricRow) => RubricRow): WholeRubric => ({
  ...rubric,
  rows: rubric.rows.map(row => (row.id === id ? change(row) : row)),
});

export const withNewRow = (rubric: WholeRubric): WholeRubric => ({
  ...rubric,
  rows: [...rubric.rows, newRow(rubric.rows.length + 1)],
});

/** Nobody has touched it: "Criterion 1", with nothing in it. */
const isUntouched = ({ name, tagIds, words }: RubricRow): boolean =>
  name === 'Criterion 1' && !tagIds.length && !Object.values(words).some(text => text.trim());

/** A row named for a competency and linked to it, with its words. It takes the place of a first row nobody touched. */
export function withCompetencyRow(rubric: WholeRubric, { tagId, name, words }: CompetencyWords): WholeRubric {
  const row = { ...newRow(rubric.rows.length + 1), name, tagIds: [tagId], words };
  const [first] = rubric.rows;
  return { ...rubric, rows: rubric.rows.length === 1 && first && isUntouched(first) ? [row] : [...rubric.rows, row] };
}

interface CompetencyWords {
  readonly tagId: LinkedTagId;
  readonly name: string;
  readonly words: RubricRow['words'];
}

/** A rubric with a row for each competency. `isShown`: only to look at, with each row known by its competency, as the work
    is scored now. */
export const competencyRubric = (
  competencies: readonly CompetencyWords[],
  name: string,
  isShown: boolean,
): WholeRubric => ({
  ...newRubric(),
  name,
  rows: competencies.map(({ tagId, name: named, words }, at) => ({
    ...newRow(at + 1),
    name: named || 'Criterion',
    words,
    ...(isShown ? { id: toRowId(tagId) } : { tagIds: [tagId] }),
  })),
});

/** A copy under it, with none of its scores. */
export function withDuplicate(rubric: WholeRubric, id: RowId): WholeRubric {
  const rows = rubric.rows.flatMap(row => {
    if (row.id !== id) return row;
    const boxes = row.boxes.map(box => ({ ...box, id: newBoxId() }));
    return [row, { ...row, id: newRowId(), name: `${row.name || 'Criterion'} (Copy)`, boxes }];
  });
  return { ...rubric, rows };
}

export function withMoved(rubric: WholeRubric, id: RowId, by: -1 | 1): WholeRubric {
  const at = rubric.rows.findIndex(row => row.id === id);
  const [row, other] = [rubric.rows[at], rubric.rows[at + by]];
  if (!row || !other) return rubric;
  return { ...rubric, rows: rubric.rows.map(each => (each === row ? other : each === other ? row : each)) };
}

/** The last one stays. */
export const withoutRow = (rubric: WholeRubric, id: RowId): WholeRubric =>
  rubric.rows.length > 1 ? { ...rubric, rows: rubric.rows.filter(row => row.id !== id) } : rubric;

/** `rowId` null is the whole rubric. A competency is on it or on rows, never both. */
export function tagsTaken({ tagIds, rows }: WholeRubric, rowId: RowId | null): readonly LinkedTagId[] {
  const own = rowId === null ? rows : rows.filter(row => row.id === rowId);
  return [...tagIds, ...own.flatMap(row => row.tagIds)];
}

export function withTag(rubric: WholeRubric, rowId: RowId | null, tagId: LinkedTagId, isOn: boolean): WholeRubric {
  const set = (tagIds: readonly LinkedTagId[]) => [...tagIds.filter(id => id !== tagId), ...(isOn ? [tagId] : [])];
  if (rowId === null) return { ...rubric, tagIds: set(rubric.tagIds) };
  return withRow(rubric, rowId, row => ({ ...row, tagIds: set(row.tagIds) }));
}

/** A blank, or less than 0, is 1. At 0 the row is left out of the overall level. */
export function weightFrom(text: string): number {
  const weight = Number(text);
  return text.trim() && weight >= 0 ? weight : 1;
}

const PLAIN = { 4: 4, 3: 3, 2: 2, 1: 1 } as const;

export const pointsAt = ({ points }: RubricRow, level: number): number => points?.[level] ?? level;

/** What a level is worth. A blank goes back to its own number. */
export function withPoints(row: RubricRow, level: number, text: string): RubricRow {
  const typed = Number(text);
  const worth = text.trim() && Number.isFinite(typed) ? typed : level;
  const points = { ...PLAIN, ...row.points, [level]: worth };
  const isPlain = Object.entries(points).every(([at, each]) => Number(at) === each);
  return { ...row, points: isPlain ? null : points };
}

export const withBox = (row: RubricRow, level: number): RubricRow => ({
  ...row,
  boxes: [...row.boxes, { id: newBoxId(), level, label: '' }],
});

export const withBoxLabel = (row: RubricRow, id: CheckId, label: string): RubricRow => ({
  ...row,
  boxes: row.boxes.map(box => (box.id === id ? { ...box, label } : box)),
});

/** The comments at one level of a row, `at` counting only those. One past the last is a new one, while there is room. */
export function withComment(row: RubricRow, level: number, at: number, text: string): RubricRow {
  const mine = row.comments.filter(comment => comment.level === level);
  const old = mine[at];
  if (old) return { ...row, comments: row.comments.map(each => (each === old ? { level, text } : each)) };
  if (row.comments.length >= MOST_COMMENTS) return row;
  return { ...row, comments: [...row.comments, { level, text }] };
}

export function withOverallComment(rubric: WholeRubric, at: number, text: string): WholeRubric {
  const { comments } = rubric;
  if (at < comments.length) return { ...rubric, comments: comments.map((each, place) => (place === at ? text : each)) };
  return comments.length >= MOST_COMMENTS ? rubric : { ...rubric, comments: [...comments, text] };
}

/** Ready to keep: lines left empty are nothing, and a row with no name is "Criterion 2". */
export const tidied = (rubric: WholeRubric, name: string): WholeRubric => ({
  ...rubric,
  name: name.trim(),
  comments: rubric.comments.filter(text => text.trim()),
  rows: rubric.rows.map((row, at) => ({
    ...row,
    name: row.name.trim() || `Criterion ${at + 1}`,
    boxes: row.boxes.filter(({ label }) => label.trim()),
    comments: row.comments.filter(({ text }) => text.trim()),
  })),
});

const topOf = (row: RubricRow): number => Math.max(...[1, 2, 3, 4].map(level => pointsAt(row, level)));

/** Before a row students are scored on is taken off. */
export const removeQuestion = (row: RubricRow, scored: number) => ({
  title: 'Remove a scored criterion?',
  message: `“${row.name || 'This criterion'}” has scores from ${countOf(scored, 'student')}. Removing it drops those scores from every assessment that uses this rubric.`,
  yes: 'Remove and drop scores',
});

/** Said while a change to a scored row's points moves grades already given. '' for none. `scored` counts by row. */
export function pointsNote(was: WholeRubric, now: WholeRubric, scored: Readonly<Record<string, number>>): string {
  const changed = was.rows.flatMap(row => {
    const next = now.rows.find(({ id }) => id === row.id);
    const isMoved = next && scored[row.id] && topOf(next) !== topOf(row);
    return isMoved ? `“${row.name}” (${topOf(row)} to ${topOf(next)} points)` : [];
  });
  if (!changed.length) return '';
  return `Top value changed for ${changed.join(', ')}. Past scores keep their level, but overall grades on assessments using this rubric will change.`;
}

/** What of a rubric decides a grade: not its words, its boxes or its comments. */
const inGrades = ({ tagIds, rows, style }: WholeRubric) => [
  tagIds,
  style === 'single_point',
  rows.map(row => [row.id, row.weight, row.points, row.tagIds]),
];

const FOUR = [1, 2, 3, 4].map(level => ({ level, mod: 0 }));
/** A level added where every other counts as it did moves nothing. */
const keepsLevels = (was: WholeRubric, now: WholeRubric): boolean =>
  (was.levels ?? FOUR).every(step => (now.levels ?? FOUR).some(at => at.level === step.level && at.mod === step.mod));

/** Whether past grades may move: a scored rubric whose weights, points, levels, rows or competencies changed. */
export const movesPast = (was: WholeRubric, now: WholeRubric, students: number): boolean =>
  students > 0 && !(keepsLevels(was, now) && isSame(inGrades(was), inGrades(now)));

/** A row taken off takes its scores with it, which was asked about, and which no Undo brings back. */
export const canTakeBack = (was: WholeRubric, now: WholeRubric, scored: Readonly<Record<string, number>>): boolean =>
  was.rows.every(({ id }) => !scored[id] || now.rows.some(row => row.id === id));

/** Before a change to it that moves past grades is saved. */
export const rubricMoves = (was: WholeRubric, students: number, isUndoable: boolean) => ({
  title: 'Change How This Counts?',
  message: `“${was.name}” has scores for ${countOf(students, 'student')}. ${isUndoable ? MOVES_GRADES : 'This changes students’ grades.'}`,
  yes: 'Save Changes',
});

export const rubricChanged = ({ name }: WholeRubric): string => `Changed how “${name}” counts.`;

/** Before what was written is lost. */
export const discardRubric = ({ name }: WholeRubric) => ({
  title: LABELS.discardRubric,
  message: `${name.trim() || 'This rubric'} isn’t saved. What you wrote in it is lost.`,
  yes: LABELS.discard,
  no: LABELS.keepEditing,
  isDanger: true,
});
