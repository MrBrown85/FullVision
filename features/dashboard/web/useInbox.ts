import type { RefObject } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { lookForGroupsAsking, readGroupsAsking } from '../../../data-api/asking.ts';
import { keepClassChoice, readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { readInbox } from '../../../data-api/inbox.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import type { GradeAsk, ToGradeView } from '../model/inbox.ts';
import { firstWaiting, isTaking, readInboxView, readToGradeView } from '../model/inbox.ts';
import { LABELS } from '../model/labels.ts';
import { coverFor, readRollShown } from '../model/rollCall.ts';
import { useCounted } from './useCounted.ts';
import type { FilesOver } from './useFileDrag.ts';
import { useFileDrag } from './useFileDrag.ts';

/** What the Inbox is on, and what a press or a drop does to it. */
export interface InboxState {
  readonly tile: RefObject<HTMLElement | null>;
  readonly mode: 'stacks' | 'rollcall';
  readonly open: AssessmentId | null;
  readonly setOpen: (assessmentId: AssessmentId | null) => void;
  /** Add Work was pressed: the tile is the assessments to choose from. */
  readonly isAdding: boolean;
  readonly setAdding: (isAdding: boolean) => void;
  /** For a moment after that. */
  readonly isGliding: boolean;
  readonly said: string;
  readonly over: FilesOver | null;
  /** What files held over Roll Call are told. */
  readonly cover: ReturnType<typeof coverFor>;
  /** `hold`: keeps the files chosen for it. */
  readonly add: (assessmentId: AssessmentId, hold?: () => void) => void;
  readonly start: (from: HTMLElement) => void;
}

/** Adds work to one assessment on its own page, with these files when some were dropped. */
export type OnAddWork = (assessmentId: AssessmentId, files: DataTransfer | null) => void;

/** When the teacher last looked, as text, for the dots on new work. The look ends when they leave the page or the class. */
function useSeen(classId: ClassId): string {
  const [seen] = useState(() => String(Date.parse(readClassChoice('inbox-seen', classId)) || 0));
  useEffect(() => {
    const look = () => keepClassChoice('inbox-seen', classId, new Date().toISOString());
    if (seen === '0') look(); // a first look starts the time: nothing is new until then
    return look;
  }, [classId, seen]);
  return seen;
}

/** Groups can ask at any moment: read again as the class changes, at most every 30 seconds. */
function useGroupsAsking(classId: ClassId, isOn: boolean): void {
  const rest = useRest();
  const asked = useRef(0);
  useLayoutEffect(() => {
    if (!isOn || Date.now() - asked.current < 30_000) return;
    asked.current = Date.now();
    lookForGroupsAsking(classId).catch(() => {}); // the last read stands
  }, [classId, isOn, rest]);
}

/** Adding to an assessment, from a press or a drop. It can have stopped taking work since it was drawn. */
function addsTo(classId: ClassId, onAddWork: OnAddWork, refuse: (words: string) => void) {
  const add: InboxState['add'] = (assessmentId, hold) => {
    if (!isTaking(classId, assessmentId)) return refuse(hold ? LABELS.stoppedFiles : LABELS.stopped);
    hold?.();
    onAddWork(assessmentId, null);
  };
  const drop = (target: string, files: DataTransfer) => {
    const assessmentId = toAssessmentId(target);
    if (isTaking(classId, assessmentId)) onAddWork(assessmentId, files);
    else refuse(LABELS.stoppedFiles);
  };
  return { add, drop };
}

const GLIDE_MS = 250;

/** True for as long as a glide lasts, however slow the computer. */
function useGlide(): readonly [isGliding: boolean, glide: () => void] {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!at) return undefined;
    const timer = setTimeout(() => setAt(0), GLIDE_MS);
    return () => clearTimeout(timer);
  }, [at]);
  return [at > 0, () => setAt(Date.now())];
}

/** Whether the tile is the assessments to choose from, and what it `said` of the last press. */
function useAdding() {
  const [isAdding, setIsAdding] = useState(false);
  const [said, setSaid] = useState('');
  const [isGliding, glide] = useGlide();
  const show = (is: boolean, words: string) => {
    glide();
    setSaid(words);
    setIsAdding(is);
  };
  return {
    isAdding,
    said,
    isGliding,
    setAdding: (is: boolean) => show(is, ''),
    refuse: (words: string) => show(true, words),
  };
}

/** Which stack is open in each class, until another class is shown. */
let lastOpen: { readonly classId: ClassId; readonly id: AssessmentId } | null = null;

export function useInbox(props: {
  readonly classId: ClassId;
  readonly hasInbox: boolean;
  readonly onGrade: (ask: GradeAsk, from: HTMLElement) => void;
  readonly onQuiz: (assessmentId: AssessmentId) => void;
  readonly onAddWork: OnAddWork;
}): { readonly view: ToGradeView; readonly state: InboxState } {
  const { classId, hasInbox, onAddWork } = props;
  const seen = useSeen(classId);
  useGroupsAsking(classId, hasInbox);
  const groups = useDoor(() => readGroupsAsking(classId)); // read after the page is drawn, so at once when they come
  const view = useCounted(() => readToGradeView(classId, seen), classId, groups);
  const mode = useDoor(() => readInboxView(classId));
  const [picked, setPicked] = useState(() => (lastOpen?.classId === classId ? lastOpen.id : null));
  const { refuse, ...adding } = useAdding();
  const tile = useRef<HTMLElement>(null);
  const roll = useDoor(() => (mode === 'rollcall' ? readRollShown(classId).now : null));
  const dropOn = roll && isTaking(classId, roll.id) ? roll : null;
  const setOpen = (id: AssessmentId | null) => {
    lastOpen = id && { classId, id };
    setPicked(id);
  };
  const { add, drop } = addsTo(classId, onAddWork, refuse);
  const over = useFileDrag(tile, dropOn?.id ?? null, drop);
  const state: InboxState = {
    tile,
    mode,
    // One whose work is all graded has shut itself.
    open: view.stacks.some(({ assessmentId, isQuiz }) => assessmentId === picked && !isQuiz) ? picked : null,
    setOpen,
    ...adding,
    over,
    cover: coverFor(roll, readInbox(classId).taking),
    add,
    start: from => {
      const first = firstWaiting(classId);
      if (first) return 'quiz' in first ? props.onQuiz(first.quiz) : props.onGrade(first, from);
    },
  };
  return { view, state };
}
