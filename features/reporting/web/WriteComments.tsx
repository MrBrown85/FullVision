import type { ReactNode } from 'react';
import { useState } from 'react';
import { readEngineState } from '../../../data-api/commentEngine.ts';
import { readFactsState } from '../../../data-api/commentFacts.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { NothingToRead } from '../model/empty.ts';
import { waitingFor } from '../model/empty.ts';
import { LABELS } from '../model/labels.ts';
import type { WriteCommentsPage } from '../model/page.ts';
import type { OpenBoxes } from './Boxes.tsx';
import { InPlace } from './InPlace.tsx';
import type { ReportingTab } from './Reporting.tsx';
import { Reporting } from './Reporting.tsx';
import { Toolbar } from './Toolbar.tsx';
import { useKeys } from './useKeys.ts';
import css from './WriteComments.module.css';
import { WritingPage } from './WritingPage.tsx';

/** Where an arrow key is the control's own. */
const TAKES_ARROWS =
  'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [role="slider"], [role="separator"]';

/** Where the page leads. */
export interface Ways {
  readonly dashboard: string;
  readonly questionnaires: string;
  /** Opens the student's own box. */
  readonly editStudent: () => void;
}

export interface PageProps {
  readonly classId: ClassId;
  readonly page: WriteCommentsPage;
  readonly ways: Ways;
  readonly onStudent: (student: StudentId) => void;
  /** Whose comment an arrow opens: the list may be showing only some. */
  readonly beside: (isDown: boolean) => StudentId | null;
  readonly onTab: (tab: ReportingTab) => void;
  readonly openGrader: (piece: AssessmentId, opener: HTMLElement) => void;
}

/** Each student's comment for one report, written from what FullVision knows of them. */
export function WriteComments(props: PageProps) {
  const { classId, page } = props;
  const { shown, report } = page;
  const [open, setOpen] = useState<OpenBoxes>(readOpen);
  const state = useDoor(() => readFactsState(classId));
  useArrows(props);
  const isKnown = shown !== null && shown.comment.isWritten !== null;
  if (shown && isKnown && state === 'here') {
    return (
      // Afresh for each student and report, so nothing open or typed carries over to another's.
      <WritingPage
        key={`${shown.student.id}|${report}`}
        {...props}
        shown={shown}
        open={open}
        onOpen={next => setOpen(keepOpen(next))}
      />
    );
  }
  const waits = isKnown ? waitingFor(readEngineState()) : page.empty;
  return (
    <Frame {...props}>
      <NoStudent empty={waits} name={shown?.student.name} />
    </Frame>
  );
}

const Frame = (props: PageProps & { readonly children: ReactNode }) => (
  <Reporting
    tab="questionnaire"
    onTab={props.onTab}
    tools={<Toolbar classId={props.classId} page={props.page} doing={null} />}
  >
    {props.children}
  </Reporting>
);

/** The boxes stay as they were left until the app is loaded again. */
let kept: OpenBoxes = { habits: true };
const readOpen = () => kept;
const keepOpen = (open: OpenBoxes) => (kept = open);

/** ↑ and ↓ go through the list from anywhere on the page. */
function useArrows({ page: { shown }, beside, onStudent, onTab }: PageProps): void {
  useKeys(event => {
    if (!shown || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest(TAKES_ARROWS)) return;
    if (document.querySelector('[role="dialog"]')) return;
    event.preventDefault();
    const isDown = event.key === 'ArrowDown';
    const next = beside(isDown);
    if (next) onStudent(next);
    else if (isDown) onTab('progress');
  });
}

/** The page with nobody to show, or with their comment on its way. */
export function NoStudent({ empty, name }: { readonly empty: NothingToRead; readonly name?: string | undefined }) {
  return (
    <div className={css['wait']}>
      <h1 className={css['title']}>{name ?? LABELS.writeComments}</h1>
      <InPlace empty={empty} />
    </div>
  );
}
