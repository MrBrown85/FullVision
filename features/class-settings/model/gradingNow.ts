// The Grading tab as the Mac app shows it: everything on it worked out at once from what is typed, since the Mac asks
// the rules across a bridge. The web reads the same rules as it draws.
import type { CategoryId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { CheckedStudent, LetterChange } from '../../../data-api/checkStudent.ts';
import { checkStudent, lettersThatChange, readOverallNow } from '../../../data-api/checkStudent.ts';
import { may } from '../../../data-api/access.ts';
import { isSame } from '../../../data-api/same.ts';
import type { CategoryNotice, Scale, WeightedCategory } from '../../../data-api/percentSetup.ts';
import { readCategoryNotice, readPercentSetup, stepPercents } from '../../../data-api/percentSetup.ts';
import { readStudents } from '../../../data-api/students.ts';
import { effectSaid, firstOf, overallSaid, scoresSaid } from './checkWords.ts';
import type { GradingTab, StyleCard } from './grading.ts';
import { LEVEL_ORDERS, methodName, readGradingTab, STYLES } from './grading.ts';
import type { PercentDraft, Rebased, TypedOver } from './percentDraft.ts';
import {
  canSavePercent,
  isPercentChanged,
  moveWork,
  rebasePercent,
  savedOthers,
  setScale,
  workIn,
} from './percentDraft.ts';
import {
  modeName,
  MODES,
  noticeSaid,
  percentRules,
  ROUNDINGS,
  totalSaid,
  typedLine,
  uncategorizedSaid,
} from './percentWords.ts';
import type { Handle, Preset, PresetLine } from './scale.ts';
import {
  editScale,
  handleKey,
  levelName,
  markersOf,
  movedOf,
  percentText,
  presetLines,
  presetScale,
  putBack,
  rangeOf,
  startOf,
  STEPS,
  stepName,
  valueOf,
} from './scale.ts';

/** A marker, or the % where a proficiency starts. */
export interface RulerGrip {
  /** "3+", or "from-3" for a start. */
  readonly key: string;
  readonly text: string;
  readonly says: string;
  /** "3+ counts as", before the box it is typed in. */
  readonly asks: string;
  readonly level: number;
  readonly percent: number;
  readonly isLow: boolean;
  readonly isStart: boolean;
  /** How far a drag can take it. */
  readonly low: number;
  readonly high: number;
}
/** Where a grip was saved: a press puts it back. */
export interface RulerGhost {
  readonly key: string;
  readonly text: string;
  readonly back: string;
  readonly percent: number;
  readonly isLow: boolean;
  readonly isStart: boolean;
}
export interface RulerBand {
  readonly level: number;
  readonly name: string;
  readonly from: number;
  readonly to: number;
}
export interface RulerNow {
  readonly grips: readonly RulerGrip[];
  readonly ghosts: readonly RulerGhost[];
  readonly bands: readonly RulerBand[];
}

const LEVELS = [1, 2, 3, 4];
const handleOf = (key: string): Handle => {
  if (key.startsWith('from-')) return { level: Number(key.slice(5)) };
  return { step: STEPS.find(step => step === key) ?? '1' };
};

function gripOf(scale: Scale, handle: Handle, look: Pick<RulerGrip, 'text' | 'says' | 'level' | 'isLow'>): RulerGrip {
  const [low, high] = rangeOf(scale, handle);
  const isStart = 'level' in handle;
  const asks = isStart ? `${levelName(handle.level)} starts at` : `${stepName(handle.step)} counts as`;
  return { ...look, key: handleKey(handle), asks, percent: valueOf(scale, handle), isStart, low, high };
}

/** The ruler with a scale on it. The scale it was saved with is behind it as ghosts. */
export function readRuler(shown: Scale, saved: Scale): RulerNow {
  const markers = markersOf(shown).map(({ step, ...look }) =>
    gripOf(shown, { step }, { ...look, text: stepName(step) }),
  );
  const starts = LEVELS.slice(1).map(level => {
    const at = `${startOf(shown, level)}%`;
    return gripOf(shown, { level }, { level, isLow: false, text: at, says: `${levelName(level)} starts at ${at}` });
  });
  const lows = markersOf(saved).filter(({ isLow }) => isLow);
  const ghosts = movedOf(saved, shown).map(({ handle, name, from, back }) => {
    const isStart = 'level' in handle;
    const isLow = !isStart && lows.some(({ step }) => step === handle.step);
    return {
      key: handleKey(handle),
      text: isStart ? `${percentText(from)}%` : name,
      back,
      percent: from,
      isLow,
      isStart,
    };
  });
  const cuts = [0, ...LEVELS.slice(1).map(level => startOf(shown, level)), 100];
  const bands = LEVELS.map(level => ({
    level,
    name: levelName(level),
    from: cuts[level - 1] ?? 0,
    to: cuts[level] ?? 100,
  }));
  return { grips: [...starts, ...markers], ghosts, bands };
}

/** What a change of the ruler makes of the draft, and why what was typed isn't taken. */
export interface RulerEdit {
  readonly draft: PercentDraft;
  readonly problem: string;
}
export function typeGrip(draft: PercentDraft, key: string, typed: string): RulerEdit {
  const { scale, problem } = editScale(draft.scale, handleOf(key), typed);
  return { draft: setScale(draft, scale), problem };
}
export function putGripBack(draft: PercentDraft, key: string): RulerEdit {
  const { scale, problem } = putBack(draft.saved.scale, draft.scale, handleOf(key));
  return { draft: setScale(draft, scale), problem };
}
export const takePreset = (draft: PercentDraft, preset: Preset): PercentDraft =>
  setScale(draft, presetScale(preset, draft.scale));

/** The draft over what another device has saved since. Null while nothing has. */
export function rebasedPercent(classId: ClassId, draft: PercentDraft): Rebased | null {
  const now = readPercentSetup(classId);
  return isSame(now, draft.saved) ? null : rebasePercent(draft, now);
}

/** Words in a coloured box, with what was typed to copy from. */
export interface GradingNotice {
  readonly says: string;
  readonly lines: readonly string[];
  /** Its button leaves off what an older FullVision kept. */
  readonly isKept: boolean;
}
export interface CategoryNow {
  readonly category: WeightedCategory;
  readonly mode: string;
  /** How much work it holds, and the saved categories that could take it. */
  readonly work: number;
  readonly others: readonly WeightedCategory[];
}
export interface GradingNow {
  readonly tab: GradingTab;
  readonly canChange: boolean;
  readonly styles: readonly StyleCard[];
  /** The words of each choice: Emerging First, then Extending First. */
  readonly orders: readonly string[];
  /** Total Points, then Average of Percentages. */
  readonly modes: readonly string[];
  /** Whole, then one decimal. */
  readonly roundings: readonly string[];
  readonly ruler: RulerNow;
  readonly presets: readonly PresetLine[];
  readonly categories: readonly CategoryNow[];
  readonly isWhole: boolean;
  readonly total: string;
  /** Work in no category, said, and where it could go. '' for none. */
  readonly uncategorized: string;
  readonly toChoose: readonly WeightedCategory[];
  readonly notice: GradingNotice | null;
  readonly rules: readonly string[];
  readonly isChanged: boolean;
  readonly canSave: boolean;
}

function noticeOf(classId: ClassId, lost: TypedOver | null): GradingNotice | null {
  const here: CategoryNotice | null = lost?.categories.length
    ? { kind: 'changed', from: '', isRestCopied: false, typed: lost.categories }
    : null;
  const notice = readCategoryNotice(classId) ?? here;
  return notice && { says: noticeSaid(notice), lines: notice.typed.map(typedLine), isKept: notice.kind === 'kept' };
}

/** Everything on the tab but Check With a Student. `draft` is null until Edit. */
export function readGrading(
  classId: ClassId,
  draft: PercentDraft | null,
  lost: TypedOver | null,
  preset: Preset | null,
): GradingNow {
  const saved = readPercentSetup(classId);
  const shown = draft ?? { ...saved, saved, moves: [] };
  const loose = shown.categories.length ? workIn(classId, shown, null).length : 0;
  return {
    tab: readGradingTab(classId),
    canChange: may(classId, 'manage'),
    styles: STYLES,
    orders: LEVEL_ORDERS.map(({ name }) => name),
    modes: MODES.map(({ name }) => name),
    roundings: ROUNDINGS.map(({ name }) => name),
    ruler: readRuler(preset ? presetScale(preset, shown.scale) : shown.scale, saved.scale),
    presets: presetLines(shown.scale),
    categories: shown.categories.map(category => ({
      category,
      mode: modeName(category.mode),
      work: workIn(classId, shown, category.id).length,
      others: savedOthers(shown, category.id),
    })),
    isWhole: shown.isWhole,
    total: totalSaid(shown),
    uncategorized: loose ? uncategorizedSaid(loose) : '',
    toChoose: savedOthers(shown, null),
    notice: noticeOf(classId, lost),
    rules: percentRules(stepPercents(saved.scale)[STEPS.indexOf('3')] ?? 0),
    isChanged: draft !== null && isPercentChanged(draft),
    canSave: draft !== null && canSavePercent(draft),
  };
}

/** Work in no category goes where the teacher chose. */
export const moveLoose = (classId: ClassId, draft: PercentDraft, to: CategoryId): PercentDraft =>
  moveWork(classId, draft, null, to);

export interface CheckedLine {
  readonly key: string;
  readonly code: string;
  readonly scores: string;
  readonly level: string;
}
export interface CheckChoice {
  readonly id: StudentId;
  readonly name: string;
}
export interface CheckNow {
  readonly students: readonly CheckChoice[];
  readonly chosen: StudentId;
  readonly overall: string;
  /** "Was B 78.9%", when the draft changes it. */
  readonly was: string;
  readonly method: string;
  readonly competencies: readonly CheckedLine[];
  readonly checked: CheckedStudent;
  readonly letters: readonly LetterChange[];
  /** "4 of 27", and how many are not listed: "and 2 more". */
  readonly lettersOf: string;
  readonly lettersMore: string;
  /** What the draft would do, said under the ruler. */
  readonly effect: string;
}

/** One student under the scale on the ruler. Null for a class with none. */
export function readCheck(
  classId: ClassId,
  picked: StudentId | null,
  draft: PercentDraft | null,
  preset: Preset | null,
): CheckNow | null {
  const students = readStudents(classId, 'lastName').map(({ id, firstName, lastName }) => ({
    id,
    name: `${firstName} ${lastName}`.trim(),
  }));
  const student = students.find(({ id }) => id === picked) ?? students[0];
  if (!student) return null;
  const scale = draft && (preset ? presetScale(preset, draft.scale) : draft.scale);
  const checked = checkStudent(classId, student.id, scale);
  const before = scale ? readOverallNow(classId, student.id) : checked.overall;
  const was = before === checked.overall ? '' : `Was ${before || 'No scores yet'}`;
  const changes = scale ? lettersThatChange(classId, scale) : [];
  const { shown, more } = firstOf(changes);
  const { method, recent } = readGradingTab(classId);
  const limit = method === 'mostRecent' ? null : recent;
  return {
    students,
    chosen: student.id,
    overall: overallSaid(checked),
    was,
    method: methodName(method),
    competencies: checked.competencies.map(({ key, code, scores, level }) => ({
      key,
      code,
      level,
      scores: scoresSaid(scores, limit),
    })),
    checked,
    letters: shown,
    lettersOf: `${changes.length} of ${students.length}`,
    lettersMore: more,
    effect: effectSaid({ name: student.name, checked, was, changes }),
  };
}
