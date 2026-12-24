// The rows of a block in an open card: one for each criterion or competency, each with a line for whoever it is graded
// for. Most rows have one line. On group work some are graded for each member, or a member is apart on one.
import type { CompetencyMark } from '../../../data-api/byCompetency.ts';
import { readCompetencyMarks, readCompetencyRows, readExtraRows } from '../../../data-api/byCompetency.ts';
import type { Block, RowLines } from '../../../data-api/blocks.ts';
import { readRowLines } from '../../../data-api/blocks.ts';
import type { AssessmentId, CheckId, ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { Marking, MarkingLevel, RowComment } from '../../../data-api/marking.ts';
import { readFourLevels, readMarked, readMarking } from '../../../data-api/marking.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readSuggested } from '../../../data-api/suggestions.ts';
import { LABELS } from './labels.ts';

interface LineLevel {
  /** What picks it. */
  readonly key: number;
  readonly name: string;
  /** "PRF", for when the names don't fit. '' on a rubric's own levels, which go by their numbers. */
  readonly short: string;
  /** "5" beside the name of a rubric's own level. '' on the four. */
  readonly number: string;
  /** 1 to 4: its colour. */
  readonly level: number;
  readonly isChosen: boolean;
  readonly tip: string;
  /** What the rubric says at it. */
  readonly words: string;
  readonly checks: readonly { readonly id: CheckId; readonly words: string; readonly isTicked: boolean }[];
}

interface Sign {
  readonly label: string;
  readonly isOn: boolean;
  readonly isOff: boolean;
}

/** What the ticked boxes say about the level. */
interface Advice {
  /** 1 to 4, its colour. 0 for none yet. */
  readonly level: number;
  /** "Suggested: Proficient" */
  readonly words: string;
  /** '' when the level is already theirs. */
  readonly hint: string;
}

export interface LineComment {
  readonly which: RowComment;
  readonly label: string;
  readonly spoken: string;
  readonly placeholder: string;
  readonly text: string;
}

export interface Line {
  /** Whose mark it shows and saves. */
  readonly studentId: StudentId;
  /** Whose line it is, where the row has more than one: "Group 1" or "Hannah Lee". '' for the row itself. */
  readonly who: string;
  readonly isLocked: boolean;
  /** Its criteria disagree, so the level is the lowest. */
  readonly isMixed: boolean;
  readonly levels: readonly LineLevel[];
  /** On the chosen level. */
  readonly signs: { readonly minus: Sign; readonly plus: Sign } | null;
  /** How many boxes are ticked. Null on a row with none to tick. */
  readonly ticked: number | null;
  readonly advice: Advice | null;
  readonly comments: readonly LineComment[];
  /** "Hannah Only:", and the line for this student alone under a group's comment. */
  readonly own: { readonly label: string; readonly text: string } | null;
}

export interface Row {
  readonly rowId: RowId;
  readonly name: string;
  readonly words: string;
  /** Graded for each member. */
  readonly isForEach: boolean;
  /** The group's line, or the one student's. */
  readonly line: Line | null;
  /** Why the group has no line. '' when it has one. */
  readonly noLine: string;
  /** The members' own. */
  readonly own: readonly Line[];
}

/** 'waiting': the group's rubric hasn't loaded, so none of its rows can be graded. */
export type Rows = readonly Row[] | 'waiting';

interface Reading {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly marking: Marking;
  readonly byCompetency: boolean;
  readonly students: readonly Student[];
}

function adviceOf(marking: Marking, suggested: number | undefined, chosen: number): Advice | null {
  if (suggested === undefined) return null;
  const nameOf = (key: number) => marking.levels.find(level => level.key === key)?.name ?? '';
  const at = marking.levels.find(({ key }) => key === suggested);
  if (!at) return { level: 0, words: LABELS.noSuggestion, hint: LABELS.tickHint };
  const isPicked = chosen !== 0 && chosen !== suggested;
  const hint = isPicked ? `You picked ${nameOf(chosen)}. Ticks keep your choice until you clear the level.` : '';
  return { level: at.level, words: `Suggested: ${at.name}`, hint };
}

const signsOf = ({ name, takesMinus, takesPlus }: MarkingLevel, sign: number, isOff: boolean): Line['signs'] => ({
  minus: { label: `Low ${name}`, isOn: sign === -1, isOff: isOff || !takesMinus },
  plus: { label: `High ${name}`, isOn: sign === 1, isOff: isOff || !takesPlus },
});

function commentsOf(
  { classId, assessmentId, marking, byCompetency }: Reading,
  studentId: StudentId,
  rowId: RowId,
  name: string,
): readonly LineComment[] {
  if (!marking.takesComments || (byCompetency && marking.kind !== 'competencies')) return [];
  const { comment, wentBeyond } = readMarked(classId, studentId, assessmentId).comments[rowId] ?? {
    comment: '',
    wentBeyond: '',
  };
  if (marking.kind === 'singlePoint')
    return [
      { which: 'comment', label: LABELS.workOn, spoken: `${LABELS.workOn}: ${name}`, placeholder: '', text: comment },
      {
        which: 'wentBeyond',
        label: LABELS.wentBeyond,
        spoken: `${LABELS.wentBeyond}: ${name}`,
        placeholder: '',
        text: wentBeyond,
      },
    ];
  const spoken = `Comment on ${name}`;
  return [{ which: 'comment', label: LABELS.comment, spoken, placeholder: `Add a comment on ${name}`, text: comment }];
}

/** The mark on a row: its level's key, its sign, and whether its criteria disagree. */
function markOn(reading: Reading, studentId: StudentId, rowId: RowId) {
  const { classId, assessmentId, marking, byCompetency } = reading;
  if (!byCompetency) {
    const key = readMarked(classId, studentId, assessmentId).keys[rowId] ?? 0;
    const sign = readMark({ classId, studentId, assessmentId }).levels[rowId]?.plusMinus ?? 0;
    return { key, sign, isMixed: false };
  }
  const mark: CompetencyMark | undefined = readCompetencyMarks(classId, studentId, assessmentId)[rowId];
  const at = marking.levels.find(({ level }) => level === mark?.level);
  return { key: at?.key ?? 0, sign: mark?.plusMinus ?? 0, isMixed: mark?.isMixed ?? false };
}

function lineOf(reading: Reading, studentId: StudentId, row: { id: RowId; name: string }, who: string): Line {
  const { classId, assessmentId, marking, byCompetency, students } = reading;
  const { key: chosen, sign, isMixed } = markOn(reading, studentId, row.id);
  const isLocked = readMark({ classId, studentId, assessmentId }).locked;
  const marked = readMarked(classId, studentId, assessmentId);
  const own = byCompetency ? undefined : marking.rows.find(({ id }) => id === row.id);
  const levels = marking.levels.map((at): LineLevel => {
    const said = own?.levels.find(({ key }) => key === at.key);
    const name = marking.hasOwnLevels ? `${at.key} ${at.name} (counts as ${at.countsAs})` : at.name;
    return {
      key: at.key,
      name: at.name,
      short: at.short,
      number: marking.hasOwnLevels ? String(at.key) : '',
      level: at.level,
      isChosen: at.key === chosen,
      tip: said?.words && marking.kind !== 'singlePoint' ? `${name}: ${said.words}` : name,
      words: said?.words ?? '',
      checks: (said?.checks ?? []).map(check => ({ ...check, isTicked: marked.ticked.includes(check.id) })),
    };
  });
  const at = marking.levels.find(({ key }) => key === chosen);
  const boxes = levels.flatMap(({ checks }) => checks);
  const alone = byCompetency ? '' : (marked.comments[row.id]?.own ?? '');
  const firstName = students.find(({ id }) => id === studentId)?.shortName ?? '';
  return {
    studentId,
    who,
    isLocked,
    isMixed,
    levels,
    signs: at && !marking.hasOwnLevels && !isMixed ? signsOf(at, sign, isLocked) : null,
    ticked: boxes.length ? boxes.filter(({ isTicked }) => isTicked).length : null,
    advice: boxes.length ? adviceOf(marking, readSuggested(classId, studentId, assessmentId)[row.id], chosen) : null,
    comments: commentsOf(reading, studentId, row.id, row.name),
    own: alone ? { label: `${firstName} Only:`, text: alone } : null,
  };
}

/** Why nobody is left to grade as the group on a row. */
function noLineWords(
  { classId, assessmentId, students }: Reading,
  { group, graded }: Block,
  { own }: RowLines,
): string {
  const away = graded.filter(id => !own.includes(id));
  if (!away.length) return `Everyone in ${group} is graded separately on this row.`;
  const who = away.map(studentId => {
    const isExcused = readMark({ classId, studentId, assessmentId }).status === 'excused';
    return `${students.find(({ id }) => id === studentId)?.name ?? ''} is ${isExcused ? 'Excused' : 'Missing'}`;
  });
  return `${who.join(' and ')}, so no one in ${group} is graded for the group on this row.`;
}

function rowOf(reading: Reading, block: Block, row: { id: RowId; name: string; words: string }): Row | 'waiting' {
  const { classId, assessmentId, students } = reading;
  const lines = readRowLines(classId, assessmentId, block, row.id);
  if (lines === 'waiting') return 'waiting';
  const about = { rowId: row.id, name: row.name, words: row.words };
  if (!lines)
    return { ...about, isForEach: false, line: lineOf(reading, block.studentId, row, ''), noLine: '', own: [] };
  const nameOf = (id: StudentId) => students.find(student => student.id === id)?.name ?? '';
  const own = lines.own.map(id => lineOf(reading, id, row, nameOf(id)));
  const line = lines.group && lineOf(reading, lines.group, row, own.length ? block.group : '');
  const noLine = line || lines.isForEach ? '' : noLineWords(reading, block, lines);
  return { ...about, isForEach: lines.isForEach, line, noLine, own };
}

/** "Competencies Not in the Rubric": those on the work that its rubric scores nowhere, each on the four levels. */
export function extraRowsOf(classId: ClassId, assessmentId: AssessmentId, block: Block): readonly Row[] {
  const rubric = readMarking(classId, assessmentId);
  const extra = readExtraRows(classId, assessmentId);
  if (!rubric || !extra.length) return [];
  const levels = readFourLevels(classId);
  const marking: Marking = {
    ...rubric,
    kind: 'competencies',
    hasOwnLevels: false,
    levels,
    rows: [],
    takesComments: false,
  };
  const reading = { classId, assessmentId, marking, byCompetency: true, students: readStudents(classId, 'lastName') };
  return extra.flatMap(row => {
    const each = rowOf(reading, block, row);
    return each === 'waiting' ? [] : [each];
  });
}

/** `byCompetency`: Grade by Competencies, on work with a rubric. */
export function rowsOf(classId: ClassId, assessmentId: AssessmentId, block: Block, byCompetency: boolean): Rows {
  const marking = readMarking(classId, assessmentId);
  if (!marking) return [];
  const reading = { classId, assessmentId, marking, byCompetency, students: readStudents(classId, 'lastName') };
  const rows = byCompetency ? readCompetencyRows(classId, assessmentId) : marking.rows;
  const made = rows.flatMap(row => {
    const each = rowOf(reading, block, row);
    return each === 'waiting' ? [] : [each];
  });
  return made.length < rows.length ? 'waiting' : made;
}
