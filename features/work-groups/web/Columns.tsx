import type { StudentId } from '../../../data-api/ids.ts';
import type { Action } from '../../../ui/ActionMenu.tsx';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { useDragTo } from '../../../ui/useDragTo.ts';
import type { Column, MoveTo } from '../model/change.ts';
import { LABELS } from '../model/labels.ts';
import css from './ChangeGroups.module.css';
import { useGlide } from './useGlide.ts';

interface ColumnsProps {
  readonly columns: readonly Column[];
  readonly onMove: (id: StudentId, to: MoveTo) => void;
}

const placeOf = (place: string): MoveTo => (place === 'none' ? place : Number(place));

/** A column for each group, and one for the students in none. A student is dragged to another, or sent by their menu. */
export function Columns({ columns, onMove }: ColumnsProps) {
  const { list, follow } = useGlide(columns.map(({ members }) => members.map(({ id }) => id).join()).join('|'));
  const from = (id: StudentId) => columns.find(({ members }) => members.some(member => member.id === id));
  const { held, dragOf } = useDragTo<StudentId>((id, place) => {
    if (String(from(id)?.at) !== place) onMove(id, placeOf(place));
  });
  return (
    <div ref={list} className={css['columns']}>
      {columns.map(column => (
        <section
          key={column.at}
          className={css['column']}
          aria-label={column.name}
          data-place={column.at}
          data-over={held?.over === String(column.at) || undefined}
          data-asked={column.isAsked || undefined}
        >
          <header>
            <h3>{column.name}</h3>
            <span>{column.members.length}</span>
          </header>
          {column.isTheirs && <span className={css['theirs']}>{LABELS.madeByStudents}</span>}
          {column.members.map(member => (
            <Member
              key={member.id}
              member={member}
              isDragged={held?.id === member.id}
              drag={member.isHeld ? {} : dragOf(member.id)}
              actions={movesFrom(columns, column.at).map(({ name, to }) => ({
                name,
                onChoose: () => {
                  follow(member.id);
                  onMove(member.id, to);
                },
              }))}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

/** A graded one stays where they are. */
function Member(props: {
  readonly member: Column['members'][number];
  readonly isDragged: boolean;
  readonly drag: Partial<ReturnType<ReturnType<typeof useDragTo>['dragOf']>>;
  readonly actions: readonly Action[];
}) {
  const { id, name, sent, isHeld } = props.member;
  return (
    <div
      className={css['member']}
      data-student={id}
      data-still={isHeld || undefined}
      data-held={props.isDragged || undefined}
      {...props.drag}
    >
      <span className={css['name']} title={name}>
        {name}
      </span>
      {sent && <span className={css['sent']}>{sent}</span>}
      {!isHeld && (
        <ActionMenu label={`Move ${name} To…`} actions={props.actions}>
          ⋯
        </ActionMenu>
      )}
    </div>
  );
}

/** Each other group, New Group, and Not in a Group. */
function movesFrom(columns: readonly Column[], at: Column['at']): readonly { readonly name: string; to: MoveTo }[] {
  const others = columns.filter(column => column.at !== at).map(({ name, at: to }) => ({ name, to }));
  const isNone = ({ to }: { readonly to: MoveTo }) => to === 'none';
  return [
    ...others.filter(other => !isNone(other)),
    { name: LABELS.newGroup, to: 'new' },
    ...others.filter(other => isNone(other)),
  ];
}
