import { useLocation, useNavigate } from '@tanstack/react-router';
import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { readPicker } from '../data-api/classes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { studentIdNow, toStudentId } from '../data-api/ids.ts';
import { isSwitching, openClass } from '../data-api/open.ts';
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
import { Segments } from '../ui/Segments.tsx';
import { SearchBox } from '../ui/SearchBox.tsx';
import { StudentPicture } from '../ui/StudentPicture.tsx';
import { picked as pickedWith } from '../features/observations/model/filters.ts';
import type { RosterNote } from '../features/reporting/model/comments.ts';
import { tabLinked } from '../features/student/model/tabs.ts';
import { STUDENT_PAGE, studentAt } from './pages.ts';
import css from './Sidebar.module.css';
import { useCommentRoster } from './useCommentRoster.ts';
import { usePicked } from './usePicked.tsx';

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
const CHANGED =
  'Approved, but a sentence no longer matches the gradebook or your class settings. Open the student to see what changed.';
const SHOW_NAMES: Readonly<Record<RosterShow, string>> = {
  grade: 'Grade',
  percent: 'Percentage',
  both: 'Both',
  none: 'None',
};

/** The student on screen, and their tab, which the next one opens on too. */
function useShownStudent() {
  const link = new URLSearchParams(
    useLocation({ select: ({ pathname, searchStr }) => (pathname === STUDENT_PAGE ? searchStr : '') }),
  );
  const id = link.get('id');
  const shown = useDoor(() => (id ? studentIdNow(toStudentId(id)) : null));
  return { id: shown, tab: tabLinked(link.get('tab') ?? '', link.get('ob') ?? '') ?? '' };
}

/** The class, its students and the grade beside each. While any class is on its way only the picker, which names the
    one just `picked`, can be used: the students may still be the class before's. */
export function Sidebar({ classId, picked }: { readonly classId: ClassId; readonly picked: ClassId }) {
  const classes = useDoor(() => readPicker(picked));
  const isWaiting = useDoor(isSwitching) || picked !== classId;
  const students = useDoor(() => readRoster(classId));
  const [typed, setTyped] = useState('');
  const wanted = typed.trim().toLowerCase();
  const found = students.filter(s => `${s.name} ${s.firstName} ${s.lastName}`.toLowerCase().includes(wanted));
  const navigate = useNavigate();
  const shown = useShownStudent();
  const comments = useCommentRoster(classId);
  const open = async (id: ClassId) => {
    setTyped('');
    if (shown.id) await navigate({ to: '/dashboard' }); // the student isn't in the other class
    await openClass(id);
  };
  return (
    <aside className={css['sidebar']} aria-label="Student roster">
      <div className={css['top']}>
        <Picker
          label="Select course"
          choices={classes}
          chosen={picked}
          onChoose={id => void open(id).catch(reportError)}
        />
        <SearchBox
          label="Search students"
          placeholder="Search…"
          clearLabel="Clear Search"
          text={typed}
          onType={setTyped}
        />
        <div className={css['choices']} inert={isWaiting}>
          <OrderMenu classId={classId} />
          <ShowMenu classId={classId} />
        </div>
        {comments && comments.all > 0 && <LookSwitch comments={comments} />}
      </div>
      <Names
        classId={classId}
        students={comments ? found.filter(({ id }) => comments.isIn(id)) : found}
        shown={shown}
        comments={comments}
        isWaiting={isWaiting}
      />
    </aside>
  );
}

/** On Write Comments each name opens that student's comment and says where it stands, in place of the grades. */
function Names(props: {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly shown: ReturnType<typeof useShownStudent>;
  readonly comments: ReturnType<typeof useCommentRoster>;
  readonly isWaiting: boolean;
}) {
  const { classId, comments } = props;
  const list = useRef<HTMLUListElement>(null);
  const shown = comments ? comments.shown : props.shown.id;
  // On Write Comments the arrow keys move through the list from anywhere on the page. The name keeps the keyboard if the
  // list had it.
  const followed = comments?.shown;
  useEffect(() => {
    const row = followed && list.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row) return;
    row.scrollIntoView({ block: 'nearest' });
    if (list.current?.contains(document.activeElement)) row.focus({ preventScroll: true });
  }, [followed]);
  return (
    <ul ref={list} className={css['list']} inert={props.isWaiting}>
      {props.students.map(student => (
        <StudentRow
          key={student.id}
          classId={classId}
          student={student}
          href={comments?.at(student.id) ?? studentAt(classId, student.id, props.shown.tab)}
          isShown={student.id === shown}
          note={comments?.notes.get(student.id)?.words ?? ''}
        >
          {!comments && <Badges classId={classId} of={student.id} />}
          {comments && <ReadyMark note={comments.notes.get(student.id)} />}
        </StudentRow>
      ))}
    </ul>
  );
}

type CommentRoster = NonNullable<ReturnType<typeof useCommentRoster>>;

/** All the class, or only those with a reason to look. */
const LookSwitch = ({ comments }: { readonly comments: CommentRoster }) => (
  <Segments
    label="Show Students"
    kind="toggles"
    segments={[
      { id: 'all', name: `All ${comments.all}` },
      { id: 'look', name: `Needs a Look ${comments.looks}` },
    ]}
    chosen={comments.isNarrowed ? 'look' : 'all'}
    onChoose={id => comments.narrow(id === 'look')}
  />
);

/** ✓ on an approved comment, or a dot once a sentence of it no longer holds. */
function ReadyMark({ note }: { readonly note: RosterNote | undefined }) {
  if (note?.hasChanged) {
    return <span className={css['changed']} role="img" aria-label="Approved, Something Changed" title={CHANGED} />;
  }
  return note?.isReady ? (
    <span className={css['ready']} role="img" aria-label="Ready">
      ✓
    </span>
  ) : null;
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
  readonly classId: ClassId;
  readonly student: Student;
  readonly href: string;
  readonly isShown: boolean;
  /** What stands under the name. */
  readonly note: string;
  /** What stands beside it. */
  readonly children: ReactNode;
}) {
  const { classId, student } = props;
  const { picked, setPicked } = usePicked(classId);
  /** On a page that picks, a click picks this student, and Shift adds them or takes them off. */
  const pick = (event: MouseEvent) => {
    if (!picked) return;
    event.preventDefault();
    setPicked(pickedWith(picked, student.id, event.shiftKey));
  };
  return (
    <li>
      <a
        className={css['row']}
        href={props.href}
        aria-current={props.isShown ? 'page' : picked?.includes(student.id) || undefined}
        onClick={pick}
      >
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
