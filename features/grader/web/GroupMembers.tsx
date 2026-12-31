import type { StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { isRepeatPress } from '../../../ui/isRepeatPress.ts';
import { ownLineLeft, statusPicked } from '../model/act.ts';
import type { GraderGroup, GroupMember } from '../model/group.ts';
import { LABELS } from '../model/labels.ts';
import { CommentBox } from './CommentBox.tsx';
import css from './GroupMembers.module.css';
import type { Grading } from './useGrader.ts';

interface Props {
  readonly grading: Grading;
  readonly cell: Cell;
  readonly group: GraderGroup;
}

const LIST = 'grader-group';

/** Goes to the list, from the names at the top. */
export function showGroup(): void {
  const list = document.getElementById(LIST);
  list?.focus({ preventScroll: true });
  list?.scrollIntoView({ block: 'nearest' });
}

/** Students in This Group: each one's own status and grade, and who is graded separately. */
export function GroupMembers(props: Props) {
  const { grading, group } = props;
  const { title, hint, members, changeOne } = group;
  const nameOf = (id: StudentId) => members.find(({ studentId }) => studentId === id)?.name ?? '';
  return (
    <section id={LIST} tabIndex={-1} className={css['card']} aria-label={title}>
      <h3 className={css['title']}>{title}</h3>
      {hint && <p className={css['hint']}>{hint}</p>}
      {members.map(member => (
        <Member key={member.studentId} {...props} member={member} />
      ))}
      {changeOne.length > 0 && (
        <ActionMenu
          label={LABELS.changeOne}
          actions={changeOne.map(id => ({ name: nameOf(id), onChoose: () => grading.separate(id, true) }))}
          opensUp
        >
          {LABELS.changeOne}
          <Icon name="chevron" />
        </ActionMenu>
      )}
    </section>
  );
}

function Member({ grading, cell, member }: Props & { readonly member: GroupMember }) {
  const { studentId, name, isSeparate, same, grade, status, statusName, changes, line } = member;
  return (
    <div className={css['member']}>
      {isSeparate ? (
        <button type="button" className={css['link']} onClick={() => grading.goTo(studentId)}>
          {name}
        </button>
      ) : (
        <span className={css['name']}>{name}</span>
      )}
      <p className={css['grade']}>
        {isSeparate && `${LABELS.gradedSeparately} `}
        {same}
        {grade && (
          <span data-tone={grade.tone} data-level={grade.level}>
            {grade.words}
          </span>
        )}
      </p>
      <Segments
        label={statusName}
        kind="toggles"
        segments={[
          { id: 'missing', name: LABELS.missing },
          { id: 'excused', name: LABELS.excused },
          { id: 'late', name: LABELS.late },
        ]}
        chosen={status ?? 'none'}
        onChoose={(id, press) =>
          !isRepeatPress(press) && id !== 'none' && grading.tell(statusPicked({ ...cell, studentId }, id))
        }
      />
      <Own grading={grading} member={member} />
      {line && <OwnLine grading={grading} cell={{ ...cell, studentId }} line={line} />}
      {changes.length > 0 && (
        <div className={css['changes']}>
          {changes.map(line => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
    </div>
  );
}

/** What is said to one student alone, beside the group's Overall Comment at the foot. */
function OwnLine(props: Pick<Props, 'grading' | 'cell'> & { readonly line: NonNullable<GroupMember['line']> }) {
  const { grading, cell, line } = props;
  const { label, spoken, placeholder, text, savesAfter } = line;
  const box = grading.typed.boxOf(`only ${cell.studentId}`, text, typed => ownLineLeft(cell, typed), savesAfter);
  return (
    <label className={css['only']}>
      {label}
      <CommentBox box={box} aria-label={spoken} placeholder={placeholder} />
    </label>
  );
}

/** Grade Separately, or Back to Group Grade. */
const Own = ({ grading, member }: Pick<Props, 'grading'> & { readonly member: GroupMember }) =>
  member.isSeparate ? (
    <button type="button" className={css['back']} onClick={() => grading.back(member.studentId)}>
      {LABELS.backToGroup}
    </button>
  ) : (
    <ActionMenu
      label={`${LABELS.more}: ${member.name}`}
      actions={[
        { name: LABELS.separately, icon: 'student', onChoose: () => grading.separate(member.studentId, false) },
      ]}
      opensUp
    >
      <Icon name="more" />
    </ActionMenu>
  );

/** Over the cards of a student graded separately. */
export const SeparateFrom = (props: {
  readonly words: string;
  readonly studentId: StudentId;
  readonly grading: Grading;
}) => (
  <p className={css['from']}>
    {props.words}
    <button type="button" className={css['back']} onClick={() => props.grading.back(props.studentId)}>
      {LABELS.backToGroup}
    </button>
  </p>
);
