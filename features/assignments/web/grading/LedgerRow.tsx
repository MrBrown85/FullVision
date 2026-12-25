import type { KeyboardEvent } from 'react';
import { useRef } from 'react';
import type { Block } from '../../../../data-api/blocks.ts';
import { scoreTyped } from '../../../../data-api/grading.ts';
import type { AssessmentId, StudentId } from '../../../../data-api/ids.ts';
import type { Cell, Status } from '../../../../data-api/marks.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { isRepeatPress } from '../../../../ui/isRepeatPress.ts';
import { markPicked, scoreLeft, statusPicked } from '../../model/act.ts';
import type { BlockShown } from '../../model/grading.ts';
import { readBlock } from '../../model/grading.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import { useTypedBox } from '../useTypedBox.ts';
import { Player } from '../recording/Player.tsx';
import { Mark } from './BlockOf.tsx';
import { Members, SeparateNote, WorkIcon } from './BlockParts.tsx';
import { isRowKey, stepRow } from './keys.ts';
import css from './Ledger.module.css';
import { OverallComment } from './OverallComment.tsx';
import { StatusSwitch } from './StatusSwitch.tsx';

/** One row of points or Complete/Incomplete work: name, mark, status and Overall Comment. */
export function LedgerRow(props: {
  readonly assessmentId: AssessmentId;
  readonly block: Block;
  readonly order: readonly StudentId[];
}) {
  const { assessmentId, block } = props;
  const { classId, tell } = usePage();
  const { studentId } = block;
  const shown = useDoor(() => readBlock(classId, assessmentId, studentId, ''));
  if (!shown) return null;
  const cell = { classId, assessmentId, studentId };
  const isPoints = shown.score !== null;
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (!isPoints && isRowKey(event) && completeKey(event, cell, shown, tell)) event.preventDefault();
  };
  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a row of the grid: C, I and L mark it */}
      <div
        className={css['row']}
        role="group"
        aria-label={shown.name}
        tabIndex={isPoints ? undefined : 0}
        data-row={shown.isLocked ? 'locked' : 'open'}
        onKeyDown={onKey}
      >
        <span className={css['who']}>
          <span className={css['name']}>{shown.name}</span>
          <Mark shown={shown} />
          <WorkIcon assessmentId={assessmentId} studentId={studentId} shown={shown} order={props.order} />
        </span>
        {shown.score ? (
          <Score cell={cell} shown={shown} score={shown.score} />
        ) : (
          <CompleteSwitch cell={cell} shown={shown} />
        )}
        <span>{!shown.isGroup && <StatusSwitch cell={cell} status={shown.status} label={LABELS.status} />}</span>
        <OverallComment cell={cell} text={shown.comment} called={shown.called} name={shown.name} />
      </div>
      <OneRecording assessmentId={assessmentId} studentId={studentId} order={props.order} />
      {(shown.members.length > 0 || shown.separateFrom) && (
        <div className={css['under']}>
          <Members assessmentId={assessmentId} shown={shown} />
          <SeparateNote cell={cell} shown={shown} group={block.separateFrom} />
        </div>
      )}
    </>
  );
}

/** What they recorded, while one student is picked: with the class on the page the rows stay short, as today's do. */
function OneRecording(props: Parameters<typeof Player>[0]) {
  const { asked } = usePage();
  if (!asked.student) return null;
  return (
    <div className={css['recorded']}>
      <Player {...props} />
    </div>
  );
}

type Tell = ReturnType<typeof usePage>['tell'];

/** C and I mark a row and go down, L is Late, and the arrows go up and down. */
function completeKey(
  { key, currentTarget }: KeyboardEvent<HTMLElement>,
  cell: Cell,
  shown: BlockShown,
  tell: Tell,
): boolean {
  if (key === 'ArrowDown' || key === 'ArrowUp') return stepRow(currentTarget, key === 'ArrowDown' ? 1 : -1);
  const letter = key.toLowerCase();
  if (letter === 'l' && !shown.isGroup) tell(statusPicked(cell, 'late'));
  else if ((letter === 'c' || letter === 'i') && !shown.isLocked) {
    tell(markPicked(cell, letter === 'c'));
    stepRow(currentTarget, 1);
  } else return false;
  return true;
}

function CompleteSwitch({ cell, shown }: { readonly cell: Cell; readonly shown: BlockShown }) {
  const { tell } = usePage();
  return (
    <span className={css['marks']} role="group" aria-label={LABELS.mark}>
      {[true, false].map(isComplete => (
        <button
          key={String(isComplete)}
          type="button"
          tabIndex={-1}
          className={css['markButton']}
          data-complete={isComplete}
          aria-pressed={shown.complete === isComplete}
          disabled={shown.isLocked}
          onClick={event => !isRepeatPress(event) && tell(markPicked(cell, isComplete))}
        >
          <span aria-hidden="true">{isComplete ? '✓' : '×'}</span>
          {isComplete ? LABELS.markComplete : LABELS.markIncomplete}
        </button>
      ))}
    </span>
  );
}

const STATUS_KEYS: Readonly<Record<string, Status>> = { l: 'late', e: 'excused', n: 'missing' };

/** The Score box. The percent follows as it is typed. */
function Score(props: {
  readonly cell: Cell;
  readonly shown: BlockShown;
  readonly score: NonNullable<BlockShown['score']>;
}) {
  const { cell, shown, score } = props;
  const { tell } = usePage();
  const input = useRef<HTMLInputElement>(null);
  const box = useTypedBox(`score|${cell.assessmentId}|${cell.studentId}`, score.text, typed =>
    tell(scoreLeft(cell, typed, shown.called)),
  );
  const now = box.isTyped ? scoreTyped(cell, box.value) : score;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const status = STATUS_KEYS[event.key.toLowerCase()];
    if (status && !shown.isGroup) {
      box.leave();
      tell(statusPicked(cell, status));
      if (status !== 'late' && shown.status !== status) stepRow(event.currentTarget, 1);
    } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
      box.leave();
      stepRow(event.currentTarget, 1);
    } else if (event.key === 'ArrowUp') stepRow(event.currentTarget, -1);
    else if (event.key === 'Escape') box.drop();
    else return;
    event.preventDefault();
    if (event.key === 'Escape') input.current?.blur();
  };
  return (
    <span className={css['points']}>
      <input
        ref={input}
        data-score
        className={css['score']}
        inputMode="decimal"
        autoComplete="off"
        aria-label={`Score for ${shown.name}`}
        disabled={shown.isLocked}
        value={box.value}
        onChange={box.onChange}
        onBlur={box.onBlur}
        onKeyDown={onKeyDown}
      />
      <span className={css['outOf']}>/ {score.outOf}</span>
      {now.factored && <span className={css['factored']}>{now.factored}</span>}
      <span className={css['percent']}>{now.percent}</span>
    </span>
  );
}
