import type { Block } from '../../../../data-api/blocks.ts';
import { gradeSeparately, isReplacedByGroup } from '../../../../data-api/blocks.ts';
import type { AssessmentId, StudentId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { LevelDot } from '../../../../ui/LevelDot.tsx';
import { wentBackToGroup } from '../../model/act.ts';
import { rowFilled } from '../../model/fill.ts';
import type { BlockShown, CardGrading } from '../../model/grading.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import { AttachWork } from './AttachWork.tsx';
import css from './Block.module.css';
import { StatusSwitch } from './StatusSwitch.tsx';

/** Who is in a group, each with their own status, and Grade Separately behind a ⋯. */
export function Members(props: { readonly assessmentId: AssessmentId; readonly shown: BlockShown }) {
  const { classId } = usePage();
  if (!props.shown.members.length) return null;
  return (
    <div className={css['members']}>
      {props.shown.members.map(({ studentId, name, status, isSeparate }) => {
        const cell = { classId, assessmentId: props.assessmentId, studentId };
        return (
          <div key={studentId} className={css['member']}>
            <span className={css['memberName']}>{name}</span>
            {isSeparate ? (
              <span className={css['note']}>{LABELS.gradedSeparately}</span>
            ) : (
              <>
                <StatusSwitch cell={cell} status={status} label={`Status for ${name}`} />
                <ActionMenu
                  label={`More for ${name}`}
                  actions={[{ name: LABELS.gradeSeparately, icon: 'student', onChoose: () => gradeSeparately(cell) }]}
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** "Graded Separately From Group 1", and the way back, which asks when their own marks would be replaced. */
export function SeparateNote({
  cell,
  shown,
  group,
}: {
  readonly cell: Cell;
  readonly shown: BlockShown;
  readonly group: string;
}) {
  const { ask, tell } = usePage();
  if (!shown.separateFrom) return null;
  const back = async () => {
    const message = `${shown.called}’s own levels, comments and Overall Comment will be replaced by ${group}’s.`;
    const question = { title: LABELS.backToGroupAsk, message, yes: LABELS.backToGroup };
    if (!isReplacedByGroup(cell) || (await ask(question))) tell(wentBackToGroup(cell));
  };
  return (
    <span className={css['separate']}>
      <span className={css['note']}>{shown.separateFrom}</span>
      <button type="button" className={css['link']} onClick={() => void back().catch(reportError)}>
        {LABELS.backToGroup}
      </button>
    </span>
  );
}

/** See the Work, which opens the Grader on it, or where nothing is in a + to attach some here. */
export function WorkIcon(props: {
  readonly assessmentId: AssessmentId;
  readonly studentId: StudentId;
  readonly shown: BlockShown;
  readonly order: readonly StudentId[];
}) {
  const { classId, openGrader } = usePage();
  const { assessmentId, studentId } = props;
  const { work, called } = props.shown;
  if (!work) return null;
  if (work === 'attach') return <AttachWork cell={{ classId, assessmentId, studentId }} called={called} />;
  return (
    <button
      type="button"
      className={css['work']}
      data-work-of={studentId}
      aria-label={`${LABELS.seeWork}, ${called}`}
      title={LABELS.seeWork}
      onClick={event => openGrader(assessmentId, props.order, studentId, event.currentTarget)}
    >
      <Icon name="tray" />
    </button>
  );
}

/** Gives every row of the block one level, or clears them. */
export function FillRow(props: {
  readonly assessmentId: AssessmentId;
  readonly block: Block;
  readonly levels: CardGrading['levels'];
}) {
  const { classId, tell } = usePage();
  const fill = (key: number | null) => tell(rowFilled(classId, props.assessmentId, props.block, key));
  return (
    <div className={css['fill']}>
      <ActionMenu
        label={LABELS.fillRow}
        actions={[
          ...props.levels.map(({ key, name, level }) => ({
            name,
            icon: <LevelDot level={level} />,
            onChoose: () => fill(key),
          })),
          { name: LABELS.clear, icon: 'clear', onChoose: () => fill(null) },
        ]}
      >
        <Icon name="chevron" />
      </ActionMenu>
    </div>
  );
}
