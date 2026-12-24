import { readGivenTo } from '../../../../data-api/blocks.ts';
import type { AssessmentId, StudentId } from '../../../../data-api/ids.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { readCardGrading } from '../../model/grading.ts';
import { LABELS } from '../../model/labels.ts';
import { isSplit } from '../../model/menu.ts';
import { oneReturned, readOneReturn } from '../../model/returning.ts';
import { usePage } from '../pageContext.ts';
import { BlockOf } from './BlockOf.tsx';
import css from './CardGrading.module.css';
import { Ledger } from './Ledger.tsx';
import { LedgerRow } from './LedgerRow.tsx';
import { Readings } from './Readings.tsx';

/** The grading in an open card: everyone the work was given to, those Show leaves, or the one student picked. */
export function CardGrading(props: {
  readonly assessmentId: AssessmentId;
  /** Those Show leaves. Null for everyone. */
  readonly students: readonly StudentId[] | null;
}) {
  const { assessmentId } = props;
  const { classId, asked } = usePage();
  const given = useDoor(() => readGivenTo(classId, assessmentId));
  const one = asked.student;
  const students = one ? [one] : (props.students ?? given);
  const grading = useDoor(() => readCardGrading(classId, assessmentId, students));
  const mustBeRubric = useDoor(() => isSplit(classId, assessmentId));
  if (!grading) return null;
  const { scoring, blocks } = grading;
  const order = blocks.flatMap(({ graded }) => graded);
  if (scoring === 'dibels') return <Readings assessmentId={assessmentId} students={students} />;
  // One student's block keeps its place as the page steps through the class, and so the keyboard keeps its row.
  const keyOf = (studentId: StudentId) => (one ? 'one' : studentId);
  const isLevels = scoring === 'levels';
  const byCompetency = !mustBeRubric && asked.byCompetency.includes(assessmentId);
  return (
    <div className={css['grading']} data-grading>
      {isLevels ? (
        blocks.map(block => (
          <BlockOf
            key={keyOf(block.studentId)}
            assessmentId={assessmentId}
            block={block}
            grading={grading}
            byCompetency={byCompetency}
            order={order}
          />
        ))
      ) : (
        <Ledger assessmentId={assessmentId} scoring={scoring} isClass={!one && !props.students}>
          {blocks.map(block => (
            <LedgerRow key={keyOf(block.studentId)} assessmentId={assessmentId} block={block} order={order} />
          ))}
        </Ledger>
      )}
      {one && !isLevels && <OneReturn assessmentId={assessmentId} studentId={one} />}
    </div>
  );
}

/** "Saved. Not returned yet." with Return, under one student's row of points or Complete/Incomplete work, which has no
    Return of its own. */
function OneReturn(props: { readonly assessmentId: AssessmentId; readonly studentId: StudentId }) {
  const { assessmentId, studentId } = props;
  const { classId, ask } = usePage();
  const shown = useDoor(() => readOneReturn(classId, assessmentId, studentId));
  if (!shown) return null;
  const give = async () => {
    if (!shown.question || (await ask(shown.question))) oneReturned(classId, assessmentId, studentId);
  };
  return (
    <div className={css['one']}>
      {shown.mark && <span className={css['mark']}>{shown.mark}</span>}
      <span>{shown.words}</span>
      {shown.stillSees && <span className={css['still']}>{shown.stillSees}</span>}
      {shown.canReturn && (
        <button type="button" className={css['return']} onClick={() => void give().catch(reportError)}>
          {LABELS.returnOne}
        </button>
      )}
    </div>
  );
}
