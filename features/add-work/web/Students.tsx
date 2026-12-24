import { useRef } from 'react';
import { flushSync } from 'react-dom';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { Choice } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import type { AddWorkPage } from '../model/page.ts';
import type { WorkRow } from '../model/rows.ts';
import type { Dropped, useDrops } from './drops.ts';
import { StudentCard, StudentRow } from './StudentRow.tsx';
import css from './Students.module.css';
import type { useAdding } from './useAdding.ts';
import { useGlide } from './useGlide.ts';

/** Every student, in Column as rows, in Grid as cards. */
export function Students(props: {
  readonly page: AddWorkPage;
  readonly adding: ReturnType<typeof useAdding>;
  readonly isGrid: boolean;
  readonly over: ReturnType<typeof useDrops>;
  readonly onSee: (fileId: string) => void;
}) {
  const { page, adding, isGrid, over } = props;
  const list = useRef<HTMLDivElement>(null);
  useGlide(list, '[data-placed]', '[data-student]');
  const Student = isGrid ? StudentCard : StudentRow;
  const all = page.rows.map(row => (
    <Student
      key={row.key}
      row={row}
      students={page.rows}
      pages={adding.pages}
      dropWords={over?.studentId !== row.studentId ? null : over.isMove ? row.moveHere : row.addHere}
      onSee={props.onSee}
      {...actsOn(row, adding)}
    />
  ));
  if (isGrid)
    return (
      <div ref={list} className={css['grid']} role="group" aria-label={LABELS.students}>
        {all}
      </div>
    );
  return (
    <div ref={list} role="table" aria-label={LABELS.students}>
      <div className={css['head']} role="row">
        <span role="columnheader">{LABELS.student}</span>
        <span role="columnheader">{LABELS.workToAdd}</span>
        <span role="columnheader">{LABELS.alreadyIn}</span>
      </div>
      {all}
    </div>
  );
}

/** Then the keyboard goes there, not to the top of the page. */
const then = (act: () => void, to: string): void => {
  flushSync(act);
  document.querySelector<HTMLElement>(to)?.focus();
};

/** What can be done on one row, and where the keyboard goes after it. */
function actsOn({ studentId }: WorkRow, adding: ReturnType<typeof useAdding>) {
  return {
    onFiles: (found: readonly Dropped[]) => adding.give(found, studentId),
    onChoose: (forId: AssessmentId | null, choice: Choice) => adding.choose(studentId, forId, choice),
    onTryAgain: (forId: AssessmentId | null) => adding.run.addAgain(studentId, forId),
    onPaper: () => adding.pressPaper(studentId),
    onMove: (id: string, to: StudentId) => then(() => adding.move(id, to), `[data-placed="${id}"] [aria-haspopup]`),
    onTakeOff: (id: string) =>
      then(() => adding.takeOff(id), `[data-student="${CSS.escape(studentId)}"] [data-choose]`),
    onFor: (id: string, forId: AssessmentId | null) => {
      const { classId } = adding.placeOf(studentId);
      then(() => adding.setFor(id, forId && { classId, assessmentId: forId }), `[data-placed="${id}"] select`);
    },
  };
}
