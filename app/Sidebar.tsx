import { useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { readReportBadges, readReportEnd, readReportRoster } from '../data-api/reportRoster.ts';
import { shortDay } from '../data-api/classAssignments.ts';
import { readToday } from '../data-api/classObservations.ts';
import { readPicker } from '../data-api/classes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { studentIdNow } from '../data-api/ids.ts';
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
import { LABELS as PRINTING } from '../features/print-reports/model/labels.ts';
import type { RosterNote } from '../features/reporting/model/comments.ts';
import { LABELS as COMMENTS } from '../features/reporting/model/labels.ts';
import { tabLinked } from '../features/student/model/tabs.ts';
import { STUDENT_PAGE, studentAt } from './pages.ts';
import { usePrintList, useTellFound } from './printList.ts';
import css from './Sidebar.module.css';
import { Days, Overdue } from './LastObserved.tsx';
import { useCommentRoster } from './useCommentRoster.ts';
import { useLastStudent } from './useLastStudent.ts';
import { goToNext, useLastObserved } from './useLastObserved.ts';
import { useReportBeside } from './useReportBeside.ts';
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
const SHOW_NAMES: Readonly<Record<RosterShow, string>> = {
  grade: 'Grade',
  percent: 'Percentage',
  both: 'Both',
  none: 'None',
};

/** The student on screen, and their tab, which the next one opens on too. Beside Bulletins, the one selected: View as
    Student opens as them. */
function useShownStudent(classId: ClassId) {
  const { id, tab = '', ob = '' } = useSearch({ from: `/frame${STUDENT_PAGE}`, shouldThrow: false }) ?? {};
  const shown = useDoor(() => (id ? studentIdNow(id) : null));
  const isOnBulletins = useLocation({ select: ({ pathname }) => pathname === '/bulletins' });
  const last = useLastStudent(classId);
  return { id: shown, selected: isOnBulletins ? last : null, tab: tabLinked(tab, ob) ?? '' };
}

/** The class's students with these letters in their names, in the teacher's order. */
function useFound(classId: ClassId, report: number | null, typed: string): readonly Student[] {
  const students = useDoor(() => (report === null ? readRoster(classId) : readReportRoster(classId, report)));
  const wanted = typed.trim().toLowerCase();
  return students.filter(s => `${s.name} ${s.firstName} ${s.lastName}`.toLowerCase().includes(wanted));
}

/** The class, its students and the grade beside each. While any class is on its way only the picker, which names the
    one just `picked`, can be used: the students may still be the class before's. */
export function Sidebar({ classId, picked }: { readonly classId: ClassId; readonly picked: ClassId }) {
  const classes = useDoor(() => readPicker(picked));
  const isWaiting = useDoor(isSwitching) || picked !== classId;
  const report = useReportBeside(classId);
  const [typed, setTyped] = useState('');
  const found = useFound(classId, report, typed);
  useTellFound(typed.trim() ? found.map(({ id }) => id) : null);
  const navigate = useNavigate();
  const shown = useShownStudent(classId);
  const comments = useCommentRoster(classId);
  const observed = useLastObserved(classId);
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
        <Choices classId={classId} hasGrades={!observed} isWaiting={isWaiting} />
        {report !== null && <GradesTo classId={classId} report={report} />}
        {observed && <Overdue {...observed} />}
        {comments && comments.all > 0 && <LookSwitch comments={comments} />}
      </div>
      <Names
        classId={classId}
        students={found.filter(({ id }) => (observed?.isListed(id) ?? true) && (comments?.isIn(id) ?? true))}
        shown={shown}
        comments={comments}
        observed={observed}
        report={report}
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
  readonly observed: ReturnType<typeof useLastObserved>;
  /** Reporting's, null beside any other page. */
  readonly report: number | null;
  readonly isWaiting: boolean;
}) {
  const { classId, comments, observed } = props;
  const list = useRef<HTMLUListElement>(null);
  const printing = usePrintList(classId);
  const shown = comments ? comments.shown : props.shown.id;
  // On Write Comments the arrow keys move through the list from anywhere on the page. The name keeps the keyboard if the
  // list had it.
  const followed = comments?.shown ?? printing?.shown;
  useEffect(() => {
    const row = followed && list.current?.querySelector<HTMLElement>('[aria-current="page"], [data-beside]');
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
          beside={printing?.shown ?? null}
          isSelected={student.id === props.shown.selected}
          note={comments?.notes.get(student.id)?.words ?? (isWaiting(printing, student.id) ? NEEDS_APPROVAL : '')}
        >
          {!comments && !observed && (
            <Badges classId={classId} of={student.id} report={props.report} printing={printing} />
          )}
          {observed && <Days {...observed.of(student.id)} />}
          {comments && <ReadyMark note={comments.notes.get(student.id)} />}
        </StudentRow>
      ))}
    </ul>
  );
}

const NEEDS_APPROVAL = PRINTING.needsApproval;
/** On Print Reports, whether this student's comment prints and is not approved. */
const isWaiting = (printing: ReturnType<typeof usePrintList>, id: StudentId): boolean =>
  printing?.waiting.has(id) ?? false;

type CommentRoster = NonNullable<ReturnType<typeof useCommentRoster>>;

/** All the class, or only those with a reason to look. */
const LookSwitch = ({ comments }: { readonly comments: CommentRoster }) => (
  <Segments
    label={COMMENTS.showStudents}
    kind="toggles"
    segments={[
      { id: 'all', name: `${COMMENTS.all} ${comments.all}` },
      { id: 'look', name: `${COMMENTS.needsLook} ${comments.looks}` },
    ]}
    chosen={comments.isNarrowed ? 'look' : 'all'}
    onChoose={id => comments.narrow(id === 'look')}
  />
);

/** ✓ on an approved comment, or a dot once a sentence of it no longer holds. */
function ReadyMark({ note }: { readonly note: RosterNote | undefined }) {
  if (note?.hasChanged) {
    return (
      <span className={css['changed']} role="img" aria-label={COMMENTS.changedSince} title={COMMENTS.changedTip} />
    );
  }
  return note?.isReady ? (
    <span className={css['ready']} role="img" aria-label={COMMENTS.ready}>
      ✓
    </span>
  ) : null;
}

const Choices = (props: { readonly classId: ClassId; readonly hasGrades: boolean; readonly isWaiting: boolean }) => (
  <div className={css['choices']} inert={props.isWaiting}>
    <OrderMenu classId={props.classId} />
    {props.hasGrades && <ShowMenu classId={props.classId} />}
  </div>
);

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

const Flag = () => (
  <span className={css['flag']} role="img" aria-label="Flagged">
    ⚑
  </span>
);

function StudentRow(props: {
  readonly classId: ClassId;
  readonly student: Student;
  readonly href: string;
  readonly isShown: boolean;
  /** Whose report is on screen, among several picked: they alone are the current one. */
  readonly beside: StudentId | null;
  /** Beside Bulletins, whom View as Student opens as. */
  readonly isSelected: boolean;
  /** What stands under the name. */
  readonly note: string;
  /** What stands beside it. */
  readonly children: ReactNode;
}) {
  const { classId, student } = props;
  const { picked, takesSeveral, press } = usePicked(classId);
  const [isPicked, isBeside] = [picked?.includes(student.id) ?? false, props.beside === student.id];
  /** On a page that picks, a click picks this student. On one that takes several, Shift adds them or takes them off. */
  const pick = (event: MouseEvent) => {
    if (!picked) return;
    event.preventDefault();
    const isAdding = takesSeveral && event.shiftKey;
    press(pickedWith(picked, student.id, isAdding), isAdding);
  };
  return (
    <li>
      <a
        className={css['row']}
        href={props.href}
        aria-current={props.isShown ? 'page' : (props.beside ? isBeside : isPicked || props.isSelected) || undefined}
        data-picked={isPicked || undefined}
        data-beside={isBeside || undefined}
        onClick={pick}
        onKeyDown={picked ? goToNext : undefined}
      >
        <StudentPicture initials={student.initials} colour={student.colour} />
        <span className={css['who']}>
          <span className={css['name']} title={student.name}>
            {student.flagged && <Flag />}
            {student.name}
          </span>
          {props.note && <span className={css['note']}>{props.note}</span>}
        </span>
        {props.children}
      </a>
    </li>
  );
}

function Badges(props: {
  readonly classId: ClassId;
  readonly of: StudentId;
  readonly report: number | null;
  readonly printing: ReturnType<typeof usePrintList>;
}) {
  const { classId, of, report, printing } = props;
  // Print Reports' own, in place of the grade.
  const sheets = printing?.badges.get(of);
  const badges = useDoor(() =>
    report === null ? readRosterBadges(classId, of) : readReportBadges(classId, of, report),
  );
  if (sheets)
    return (
      <span className={css['sheets']} data-look={sheets.look} title={sheets.why || undefined}>
        {sheets.words}
      </span>
    );
  // Needs Approval under the name takes its place too, as on Write Comments.
  if (isWaiting(printing, of)) return null;
  return badges.map(badge => <LevelBadge key={badge.text} {...badge} />);
}

/** Beside Reporting the grades stop at the report's last day, and the list says so. */
function GradesTo({ classId, report }: { readonly classId: ClassId; readonly report: number }) {
  const term = useDoor(() => readReportEnd(classId, report));
  if (!term) return null;
  const end = shortDay(term.ends, readToday(classId));
  const tip = `The grades are the year to date as of ${term.name || 'the report'}’s end: all work dated on or before ${end}, and undated work.`;
  return (
    <p className={css['gradesTo']} title={tip}>
      Grades to {end}
    </p>
  );
}
