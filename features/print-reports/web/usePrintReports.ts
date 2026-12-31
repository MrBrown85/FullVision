import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { dataVersion } from '../../../data-api/changes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { keepPrinting, readKeptPrinting } from '../../../data-api/printGrades.ts';
import type { Report } from '../../../data-api/reportComments.ts';
import { readComments, readReports, readReportShown } from '../../../data-api/reportComments.ts';
import { canPrint } from '../../../data-api/printable.ts';
import { readHasGrades } from '../../../data-api/reportReady.ts';
import { askForReports } from '../../../data-api/reportSaid.ts';
import { readReportRoster } from '../../../data-api/reportRoster.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { ToHear } from '../model/beforePrinting.ts';
import { toHear } from '../model/beforePrinting.ts';
import type { Fit } from '../model/fit.ts';
import { bySheets, fitOf, longest } from '../model/fit.ts';
import type { ClassKind } from '../model/partList.ts';
import type { Picks } from '../model/picking.ts';
import { beside, pickedOf } from '../model/picking.ts';
import type { FilledSide, PaperSize } from '../model/sides.ts';
import { fillReport } from '../model/sides.ts';
import type { ReportsView } from '../model/zoom.ts';
import type { Laid, Layouts } from './layouts.tsx';
import { ClassLayouts } from './layouts.tsx';
import type { SetupInUse } from './useSetup.ts';
import { useSetup } from './useSetup.ts';
import type { Undo } from './useUndo.ts';
import { useUndo } from './useUndo.ts';
import { readClass } from '../../../data-api/classes.ts';
import { readStudentsHavePage } from '../../../data-api/classAssignments.ts';

/** One student's report with what goes on each of its sides. */
export interface Filled extends Laid {
  readonly sides: readonly FilledSide[];
  readonly fit: Fit;
}

export interface PrintReportsPage extends SetupInUse, Undo {
  readonly classId: ClassId;
  readonly kind: ClassKind;
  /** By last name. */
  readonly students: readonly Student[];
  readonly picks: Picks;
  readonly pick: (picks: Picks) => void;
  /** Those picked, in the class list's order. */
  readonly picked: readonly Student[];
  /** The same as Everyone shows and prints them: whoever is on the most sheets first. */
  readonly inOrder: readonly Student[];
  readonly reports: readonly Report[];
  readonly report: number;
  readonly reportName: string;
  readonly view: ReportsView;
  readonly setView: (view: ReportsView) => void;
  /** Whose report is on screen in One Student. */
  readonly shown: Student | null;
  readonly show: (id: StudentId) => void;
  readonly previous: StudentId | null;
  readonly next: StudentId | null;
  /** Whose report Previous (-1) or Next (1) opens, going only through these. */
  readonly stepAmong: (ids: readonly StudentId[], by: 1 | -1) => StudentId | null;
  readonly paper: PaperSize;
  readonly setPaper: (paper: PaperSize) => void;
  readonly state: Layouts['state'];
  /** A class with no returned grade has nothing to print yet. */
  readonly hasGrades: boolean;
  /** Every one in the class laid out as they now stand. */
  readonly isWhole: boolean;
  readonly filled: ReadonlyMap<StudentId, Filled>;
  /** Said of them before they print, on the screen alone. */
  readonly hear: ToHear;
  /** Lays out everyone now, from the data as it is: what prints. */
  readonly fillNow: () => ReadonlyMap<StudentId, Filled>;
  /** Who a change is for: the student on screen, or null for the class. */
  readonly scope: StudentId | null;
  readonly setIsForStudent: (isForStudent: boolean) => void;
}

const fill = (laid: Layouts['laid'], paper: PaperSize): ReadonlyMap<StudentId, Filled> =>
  new Map(
    [...laid].map(([id, one]) => {
      const { drawn, report } = one;
      const sides = fillReport(drawn, paper);
      const tall = [...drawn.blocks, ...drawn.cards].reduce(
        (sum, { around, rows }) => sum + around + rows.reduce((all, row) => all + row.tall, 0),
        0,
      );
      return [id, { ...one, sides, fit: fitOf(report, sides, tall) }] as const;
    }),
  );

/** Every report of the class, measured again after each change, the one on screen first. */
function useLayouts(classId: ClassId, report: number, students: readonly Student[], shown: StudentId | null) {
  const [layouts] = useState(() => new ClassLayouts());
  const now = useSyncExternalStore(layouts.listen, layouts.read);
  const version = useDoor(dataVersion);
  const today = useDoor(() => readToday(classId));
  const ids = students.map(({ id }) => id);
  const asked = { classId, report, students: shown ? [shown, ...ids.filter(id => id !== shown)] : ids };
  const ask = useEffectEvent(() => layouts.ask(asked));
  useEffect(() => ask(), [version, today, classId, report, shown]);
  useEffect(() => layouts.close, [layouts]);
  return { now, finish: () => layouts.finish(asked) };
}

function useKind(classId: ClassId): ClassKind {
  const gradingStyle = useDoor(() => readClass(classId)?.gradingStyle ?? 'proficiency');
  const hasStudentPage = useDoor(() => readStudentsHavePage(classId));
  return { gradingStyle, hasStudentPage };
}

interface Picking {
  readonly picks: Picks;
  readonly pick: (picks: Picks) => void;
  /** Whom the class list's search has found, null for everyone. */
  readonly found: readonly StudentId[] | null;
  /** Whose course grade the Gradebook shows as IE. */
  readonly gradebookIe: ReadonlySet<StudentId>;
}

function useClass(classId: ClassId) {
  const students = useDoor(() => readStudents(classId, 'lastName'));
  const reports = useDoor(() => readReports(classId));
  const report = useDoor(() => readReportShown(classId));
  const roster = useDoor(() => readReportRoster(classId, report));
  const paper = useDoor(() => readKeptPrinting(classId).paper);
  const reportName = reports.find(({ number }) => number === report)?.name ?? '';
  const hasGrades = useDoor(() => readHasGrades(classId));
  return { students, hasGrades, roster, reports, report, reportName, paper, kind: useKind(classId) };
}

function useToHear(
  classId: ClassId,
  report: number,
  filled: PrintReportsPage['filled'],
  gradebookIe: ReadonlySet<StudentId>,
): ToHear {
  const comments = useDoor(() => readComments(classId, report));
  return toHear(
    [...filled.values()].map(each => each.report),
    comments,
    gradebookIe,
  );
}

/** Whose report is on screen: the one gone to, while they are picked, else the first. */
function useShown(picked: readonly Student[]) {
  const [chosen, setChosen] = useState<StudentId | null>(null);
  const shown = picked.find(({ id }) => id === chosen) ?? picked[0] ?? null;
  return { shown, setChosen, isChosen: chosen !== null };
}

/** Previous and Next, through the class list as it stands. `found`: whom its search has found, null for everyone. */
function stepsFrom(
  roster: readonly Student[],
  shown: StudentId | null,
  picks: Picks,
  found: readonly StudentId[] | null,
): Pick<PrintReportsPage, 'previous' | 'next' | 'stepAmong'> {
  const listed = roster.map(({ id }) => id);
  const step = (by: 1 | -1, among = found) => beside(listed, shown, picks, among, by);
  return {
    previous: step(-1),
    next: step(1),
    stepAmong: (ids, by) => step(by, found ? ids.filter(id => found.includes(id)) : ids),
  };
}

/** Print Reports for one class. Another starts it afresh. */
export function usePrintReports(classId: ClassId, { picks, pick, found, gradebookIe }: Picking): PrintReportsPage {
  const undo = useUndo();
  const inUse = useSetup(classId, undo);
  const read = useClass(classId);
  const { students, roster, report, paper } = read;
  const [view, setView] = useState<ReportsView>('one');
  const [isForStudent, setIsForStudent] = useState(false);
  useEffect(() => askForReports(classId), [classId]);

  const picked = pickedOf(roster, picks);
  const { shown, setChosen, isChosen } = useShown(picked);
  const { now, finish } = useLayouts(classId, report, students, shown?.id ?? null);
  const isKnown = useDoor(() => canPrint(classId));
  const filled = fill(now.laid, paper);
  const hear = useToHear(classId, report, filled, gradebookIe);
  // The longest first, once, unless the teacher has already gone to one.
  const first = !isChosen && now.isWhole && !picks ? longest([...filled.values()].map(({ fit }) => fit)) : null;
  if (first) setChosen(first);

  return {
    ...undo,
    ...inUse,
    classId,
    ...read,
    // While the class is read again, what was laid out before stays.
    hasGrades: read.hasGrades || (!isKnown && now.laid.size > 0),
    picks,
    pick,
    picked,
    inOrder: bySheets(picked, new Map([...filled].map(([id, { fit }]) => [id, fit]))),
    view,
    setView,
    shown,
    show: id => {
      if (picks?.length === 1) pick([id]);
      setChosen(id);
      setView('one');
    },
    ...stepsFrom(roster, shown?.id ?? null, picks, found),
    setPaper: next => keepPrinting(classId, { ...readKeptPrinting(classId), paper: next }),
    state: now.state,
    isWhole: now.isWhole,
    filled,
    hear,
    fillNow: () => fill(finish().laid, readKeptPrinting(classId).paper),
    scope: isForStudent && view === 'one' ? (shown?.id ?? null) : null,
    setIsForStudent,
  };
}
