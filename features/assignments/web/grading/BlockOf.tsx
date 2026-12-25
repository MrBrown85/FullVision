import { useRef } from 'react';
import type { Block } from '../../../../data-api/blocks.ts';
import type { AssessmentId, StudentId } from '../../../../data-api/ids.ts';
import { readPrintMark } from '../../../../data-api/rubricPrints.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import type { BlockShown, CardGrading } from '../../model/grading.ts';
import { readBlock } from '../../model/grading.ts';
import { LABELS } from '../../model/labels.ts';
import type { Row } from '../../model/lines.ts';
import { blockReturned } from '../../model/returning.ts';
import { usePage } from '../pageContext.ts';
import css from './Block.module.css';
import { FillRow, Members, SeparateNote, WorkIcon } from './BlockParts.tsx';
import { Player } from '../recording/Player.tsx';
import { LineRow } from './LineRow.tsx';
import { OverallComment } from './OverallComment.tsx';
import { StatusSwitch } from './StatusSwitch.tsx';

/** One student's, pair's or group's block on work marked with levels. */
export function BlockOf(props: {
  readonly assessmentId: AssessmentId;
  readonly block: Block;
  readonly grading: CardGrading;
  readonly byCompetency: boolean;
  /** Whose work the Grader goes through. */
  readonly order: readonly StudentId[];
}) {
  const { assessmentId, block, byCompetency } = props;
  const { classId } = usePage();
  const { studentId } = block;
  const shown = useDoor(() => readBlock(classId, assessmentId, studentId, byCompetency ? 'yes' : ''));
  if (!shown) return null;
  const cell = { classId, assessmentId, studentId };
  const { rows } = shown;
  return (
    <section className={css['block']} aria-label={shown.name}>
      <header className={css['head']}>
        <h4 className={css['name']}>{shown.name}</h4>
        <Mark shown={shown} />
        {!shown.isGroup && <Printed assessmentId={assessmentId} studentId={studentId} />}
        {!shown.isGroup && <StatusSwitch cell={cell} status={shown.status} label={LABELS.status} />}
        {shown.under && <span className={css['note']}>{shown.under}</span>}
        <SeparateNote cell={cell} shown={shown} group={block.separateFrom} />
        <WorkIcon assessmentId={assessmentId} studentId={studentId} shown={shown} order={props.order} />
        {rows !== 'waiting' && !byCompetency && (
          <FillRow assessmentId={assessmentId} block={block} levels={props.grading.levels} />
        )}
      </header>
      <Members assessmentId={assessmentId} shown={shown} />
      <Player assessmentId={assessmentId} studentId={studentId} order={props.order} />
      {rows === 'waiting' ? (
        <p className={css['waits']} role="status">
          {LABELS.groupWaits}
        </p>
      ) : (
        <Rows assessmentId={assessmentId} rows={rows} extra={shown.extra} byCompetency={byCompetency} />
      )}
      <div className={css['foot']}>
        <OverallComment cell={cell} text={shown.comment} called={shown.called} name={shown.name} />
        <BlockReturn assessmentId={assessmentId} block={block} shown={shown} />
      </div>
    </section>
  );
}

/** The rubric's rows, and under them the competencies on the work that the rubric doesn't score. */
function Rows(props: {
  readonly assessmentId: AssessmentId;
  readonly rows: readonly Row[];
  readonly extra: readonly Row[];
  readonly byCompetency: boolean;
}) {
  const { assessmentId, rows, extra, byCompetency } = props;
  return (
    <div className={css['rows']}>
      {rows.map(row => (
        <RowOf key={row.rowId} assessmentId={assessmentId} row={row} byCompetency={byCompetency} />
      ))}
      {extra.length > 0 && (
        <div className={css['extra']} role="group" aria-label={LABELS.notInRubric}>
          <h5 className={css['note']}>{LABELS.notInRubric}</h5>
          {extra.map(row => (
            <RowOf key={row.rowId} assessmentId={assessmentId} row={row} byCompetency />
          ))}
        </div>
      )}
    </div>
  );
}

/** "Draft", or "Returned Nov 3". */
export const Mark = ({ shown }: { readonly shown: BlockShown }) =>
  shown.mark && (
    <span className={css['mark']} data-draft={shown.isDraft || undefined}>
      {shown.mark}
    </span>
  );

/** Its rubric was printed, and whether it has changed since. */
function Printed(props: { readonly assessmentId: AssessmentId; readonly studentId: StudentId }) {
  const { classId } = usePage();
  const mark = useDoor(() => readPrintMark(classId, props.assessmentId, props.studentId));
  if (mark?.stands !== 'printed' && mark?.stands !== 'changed') return null;
  return (
    <span className={css['mark']} data-draft={mark.stands === 'changed' || undefined}>
      <Icon name="print" /> {mark.stands === 'printed' ? `Printed ${mark.day}` : LABELS.changedSince}
    </span>
  );
}

/** Most rows are one line. One graded for each member, or with a member apart, has its name over its lines. */
function RowOf(props: { readonly assessmentId: AssessmentId; readonly row: Row; readonly byCompetency: boolean }) {
  const { assessmentId, row, byCompetency } = props;
  const { rowId, name, words, line, own, isForEach, noLine } = row;
  const lineOf = (each: NonNullable<Row['line']>) => (
    <LineRow
      key={isForEach || each !== line ? each.studentId : 'group'}
      assessmentId={assessmentId}
      rowId={rowId}
      name={name}
      words={words}
      line={each}
      byCompetency={byCompetency}
    />
  );
  if (line && !own.length) return lineOf(line);
  return (
    <div className={css['split']}>
      <span className={css['splitName']}>
        {name} <span className={css['note']}>{isForEach ? LABELS.gradedIndividually : LABELS.gradedForGroup}</span>
      </span>
      {line && lineOf(line)}
      {noLine && <p className={css['waits']}>{noLine}</p>}
      {!isForEach && own.length > 0 && <span className={css['note']}>{LABELS.gradedSeparately}</span>}
      {own.map(lineOf)}
    </div>
  );
}

/** None while one student is picked: the row under the card has it (CardGrading.tsx). Its place is there whether or not it
    is, so nothing jumps. What is being typed is saved first: the box is left as the
    button is pressed. */
function BlockReturn(props: {
  readonly assessmentId: AssessmentId;
  readonly block: Block;
  readonly shown: BlockShown;
}) {
  const { classId, asked, tell } = usePage();
  const place = useRef<HTMLDivElement>(null);
  const { returns, called } = props.shown;
  if (returns === null || asked.student) return null;
  return (
    <div ref={place} className={css['return']} tabIndex={-1}>
      {returns !== 'none' && (
        <button
          type="button"
          className={css['returnButton']}
          disabled={returns === 'wait'}
          aria-label={`${returns === 'wait' ? LABELS.returning : LABELS.returnOne}, ${called}`}
          onClick={() => {
            tell(blockReturned(classId, props.assessmentId, props.block, called));
            place.current?.focus({ preventScroll: true });
          }}
        >
          <Icon name="send" />
          {returns === 'wait' ? LABELS.returning : LABELS.returnOne}
        </button>
      )}
    </div>
  );
}
