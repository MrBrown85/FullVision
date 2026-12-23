import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { readPicker } from '../data-api/classes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { openClass } from '../data-api/open.ts';
import {
  readRoster,
  readRosterBadges,
  readRosterOrder,
  readRosterShow,
  readRosterShows,
  setRosterOrder,
  setRosterShow,
} from '../data-api/roster.ts';
import type { RosterOrder, RosterShow } from '../data-api/roster.ts';
import type { Student } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { ChoiceMenu } from '../ui/ChoiceMenu.tsx';
import { Icon } from '../ui/Icon.tsx';
import { LevelBadge } from '../ui/LevelBadge.tsx';
import { Picker } from '../ui/Picker.tsx';
import { SearchBox } from '../ui/SearchBox.tsx';
import { StudentPicture } from '../ui/StudentPicture.tsx';
import { todayAt } from './pages.ts';
import css from './Sidebar.module.css';
import { useCommentRoster } from './useCommentRoster.ts';

const ORDER_NAMES: Readonly<Record<RosterOrder, string>> = {
  firstName: 'First Name',
  lastName: 'Last Name',
  gradeLow: 'Grade, Lowest First',
  missing: 'Most Missing Work',
  flagged: 'Flagged First',
};
const ORDERS = (['firstName', 'lastName', 'gradeLow', 'missing', 'flagged'] as const).map(id => ({
  id,
  name: ORDER_NAMES[id],
}));
const SHOW_NAMES: Readonly<Record<RosterShow, string>> = {
  grade: 'Grade',
  percent: 'Percentage',
  both: 'Both',
  none: 'None',
};

/** The class, its students and the grade beside each. */
export function Sidebar({ classId }: { readonly classId: ClassId }) {
  const classes = useDoor(() => readPicker(classId));
  const students = useDoor(() => readRoster(classId));
  const [typed, setTyped] = useState('');
  const wanted = typed.trim().toLowerCase();
  const found = students.filter(s => `${s.name} ${s.firstName} ${s.lastName}`.toLowerCase().includes(wanted));
  const comments = useCommentRoster(classId);
  const open = (id: ClassId) => {
    setTyped('');
    openClass(id).catch(reportError);
  };
  return (
    <aside className={css['sidebar']} aria-label="Student roster">
      <div className={css['top']}>
        <Picker label="Select course" choices={classes} chosen={classId} onChoose={open} />
        <SearchBox
          label="Search students"
          placeholder="Search…"
          clearLabel="Clear Search"
          text={typed}
          onType={setTyped}
        />
        <div className={css['choices']}>
          <OrderMenu classId={classId} />
          <ShowMenu classId={classId} />
        </div>
      </div>
      <Names classId={classId} students={found} comments={comments} />
    </aside>
  );
}

function Names(props: {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly comments: ReturnType<typeof useCommentRoster>;
}) {
  const { classId, comments } = props;
  const list = useRef<HTMLUListElement>(null);
  const shown = comments?.shown;
  // The arrow keys move through the list from anywhere on the page. The name keeps the keyboard if the list had it.
  useEffect(() => {
    const row = shown && list.current?.querySelector<HTMLElement>('[aria-current]');
    if (!row) return;
    row.scrollIntoView({ block: 'nearest' });
    if (list.current?.contains(document.activeElement)) row.focus({ preventScroll: true });
  }, [shown]);
  return (
    <ul ref={list} className={css['list']}>
      {props.students.map(student => (
        <StudentRow
          key={student.id}
          student={student}
          href={comments?.at(student.id) ?? todayAt('/student', { id: student.id, course: classId })}
          isShown={student.id === shown}
          note={comments?.notes.get(student.id)?.words ?? ''}
        >
          {!comments && <Badges classId={classId} of={student.id} />}
          {comments?.notes.get(student.id)?.isReady && (
            <span className={css['ready']} role="img" aria-label="Ready">
              ✓
            </span>
          )}
        </StudentRow>
      ))}
    </ul>
  );
}

function OrderMenu({ classId }: { readonly classId: ClassId }) {
  const order = useDoor(() => readRosterOrder(classId));
  return (
    <ChoiceMenu
      label={`Sort: ${ORDER_NAMES[order]}`}
      choices={ORDERS}
      chosen={order}
      onChoose={id => setRosterOrder(classId, id)}
      placement="bottom start"
    >
      <Icon name="sort" />
      <span className={css['cut']}>Sort: {ORDER_NAMES[order]}</span>
      <Icon name="chevronSmall" />
    </ChoiceMenu>
  );
}

/** A class graded by proficiency alone has two choices, and its button shows no word: there is no room beside Sort. */
function ShowMenu({ classId }: { readonly classId: ClassId }) {
  const show = useDoor(() => readRosterShow(classId));
  const shows = useDoor(() => readRosterShows(classId));
  const hasPercent = shows.includes('percent');
  const nameOf = (id: RosterShow) => (id === 'grade' && !hasPercent ? 'Proficiency' : SHOW_NAMES[id]);
  return (
    <ChoiceMenu
      label={`Grades beside each name: ${nameOf(show)}`}
      choices={shows.map(id => ({ id, name: nameOf(id) }))}
      chosen={show}
      onChoose={id => setRosterShow(classId, id)}
      placement="bottom end"
    >
      <Icon name="eye" />
      {hasPercent && <span>{show === 'percent' ? '%' : nameOf(show)}</span>}
      <Icon name="chevronSmall" />
    </ChoiceMenu>
  );
}

function StudentRow(props: {
  readonly student: Student;
  readonly href: string;
  readonly isShown: boolean;
  /** What stands under the name. */
  readonly note: string;
  /** What stands beside it. */
  readonly children: ReactNode;
}) {
  const { student } = props;
  return (
    <li>
      <a className={css['row']} href={props.href} aria-current={props.isShown ? 'page' : undefined}>
        <StudentPicture initials={student.initials} colour={student.colour} />
        <span className={css['name']}>
          {student.flagged && (
            <span className={css['flag']} role="img" aria-label="Flagged">
              ⚑
            </span>
          )}
          {student.name}
          {props.note && <span className={css['note']}>{props.note}</span>}
        </span>
        {props.children}
      </a>
    </li>
  );
}

function Badges({ classId, of }: { readonly classId: ClassId; readonly of: StudentId }) {
  const badges = useDoor(() => readRosterBadges(classId, of));
  return badges.map(badge => <LevelBadge key={badge.text} {...badge} />);
}
