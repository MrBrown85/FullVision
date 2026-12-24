// What the panel changes in the class's setup, with what each says on Undo. The page's panel does it, and the Mac app's.
import type { OptionValue } from '../../../data-api/reportSetup.ts';
import { count, placeWords } from '../model/panel.ts';
import type { FeedbackKey, PartKey } from '../model/partList.ts';
import { FEEDBACK, SETUPS } from '../model/partList.ts';
import {
  canMove,
  choose,
  movePart,
  nameOf,
  partsOn,
  setLines,
  startFrom,
  switchFeedback,
  switchPart,
  toClassSetting,
} from '../model/setup.ts';
import type { ReportCard } from '../../../data-api/reportCard.ts';
import type { Student } from '../../../data-api/students.ts';
import type { WorkToChoose } from '../model/rows.ts';
import { leaveOff } from '../model/rows.ts';
import { rowsOff, setRowsOff } from '../model/setup.ts';
import type { PrintReportsPage } from './usePrintReports.ts';

const addedOr = (isOn: boolean) => (isOn ? 'Added' : 'Removed');

export function panelActs(page: PrintReportsPage, say: (words: string) => void) {
  const { setup, change, kind, scope, shown, view } = page;
  const student = view === 'one' ? shown : null;
  return {
    turnPart: (key: PartKey, to: boolean) => {
      const whose = scope && student ? ` for ${student.shortName}` : '';
      change(switchPart(setup, key, to, scope), `${addedOr(to)} ${nameOf(key, kind)}${whose}`);
    },
    turnFeedback: (key: FeedbackKey, to: boolean) => {
      const name = FEEDBACK.find(each => each.key === key)?.name ?? '';
      change(switchFeedback(setup, key, to), `${addedOr(to)} ${name}`);
    },
    startFrom: (id: string) =>
      change(startFrom(setup, id), `Changed to ${SETUPS.find(each => each.id === id)?.name ?? ''}`),
    /** `before` is the one it goes just above, null for the last place. */
    move: (key: PartKey, before: PartKey | null, isByKey: boolean) => {
      const next = movePart(setup, key, before);
      change(next, `Moved ${nameOf(key, kind)}`, isByKey);
      say(placeWords(partsOn(next, kind, scope), key, kind));
    },
    /** One place up or down. At an end it says so. */
    step: (key: PartKey, by: 1 | -1) => {
      const movable = partsOn(setup, kind, scope).filter(each => canMove(setup, each));
      const at = movable.indexOf(key);
      if (movable[at + by]) panelActs(page, say).move(key, movable[by < 0 ? at - 1 : at + 2] ?? null, true);
      else say(`${nameOf(key, kind)} is as ${by < 0 ? 'high' : 'low'} as it goes.`);
    },
    choose: (key: PartKey, option: string, value: OptionValue) =>
      change(choose(setup, key, option, value), `Changed ${nameOf(key, kind)}`, true),
    setLines: (key: PartKey, to: number) => change(setLines(setup, key, to), `Changed ${nameOf(key, kind)}`, true),
    useClassSetting: () =>
      student && change(toClassSetting(setup, student.id), `Removed ${student.shortName}’s changes`),
  };
}

/** Listing a piece, or leaving it off, for whoever changes apply to. */
export function workActs(page: PrintReportsPage, student: Student, card: ReportCard, work: readonly WorkToChoose[]) {
  const { setup, scope, change } = page;
  const known = card.work.map(({ id, title }) => ({ id, name: title }));
  const whose = scope ? `for ${student.shortName}` : 'for everyone';
  const turn = (row: WorkToChoose, isOn: boolean) =>
    change(
      leaveOff(setup, 'assessments', known, row, !isOn, { shown: student.id, scope }),
      `${isOn ? 'Listed' : 'Left off'} ${row.name} ${whose}`,
    );
  const turnAll = (isOn: boolean) => {
    const { byClass, byStudent } = rowsOff(setup, 'assessments', known, student.id);
    // One this student hasn't got stays as another student's list left it.
    const others = (scope ? byStudent : byClass).filter(({ id }) => !work.some(row => row.id === id));
    const free = work.filter(({ heldOff }) => !heldOff);
    const changed = free.filter(({ isListed }) => isListed !== isOn).length;
    const all = scope ? student.shortName : `all ${count(page.students.length, 'student', 'students')}`;
    if (!changed) return;
    const next = isOn ? [] : [...others, ...free];
    change(
      setRowsOff(setup, 'assessments', next, scope),
      `Changed ${count(changed, 'assessment', 'assessments')} for ${all}`,
    );
  };
  return { turn, turnAll };
}
