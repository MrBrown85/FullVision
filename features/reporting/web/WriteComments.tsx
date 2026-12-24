import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import type { Report, StudentComment } from '../../../data-api/reportComments.ts';
import {
  readComments,
  readReports,
  readReportShown,
  readSupports,
  showReport,
} from '../../../data-api/reportComments.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { beside, readyOf } from '../model/comments.ts';
import { LABELS } from '../model/labels.ts';
import { CommentCard } from './CommentCard.tsx';
import type { ReportingTab } from './Reporting.tsx';
import { Reporting } from './Reporting.tsx';
import { useKeys } from './useKeys.ts';
import css from './WriteComments.module.css';

/** Where an arrow key is the control's own. */
const TAKES_ARROWS = 'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]';

interface Props {
  readonly classId: ClassId;
  /** In the student list's order. */
  readonly students: readonly Student[];
  readonly student: Student | undefined;
  readonly state: ClassState;
  /** This page in today's FullVision, which can do what this one can't yet. */
  readonly todayPage: string;
  readonly dashboard: string;
  readonly onStudent: (student: StudentId) => void;
  readonly onTab: (tab: ReportingTab) => void;
}

/** One student's comment for one report, and the way to the next. */
export function WriteComments(props: Props) {
  const { classId, student, state } = props;
  const reports = useDoor(() => readReports(classId));
  const report = useDoor(() => readReportShown(classId));
  const comments = useDoor(() => readComments(classId, report));
  const comment = comments.find(({ studentId }) => studentId === student?.id);
  useArrows(props);
  const tools = (
    <>
      <ReportPicker classId={classId} reports={reports} report={report} />
      {/* Until the class has loaded, a count of what is here so far would be wrong. */}
      {state === 'here' && comments.length > 0 && <Ready of={comments} />}
      <a className={css['today']} href={props.todayPage}>
        {LABELS.writeAndApprove}
      </a>
    </>
  );
  return (
    <Reporting tab="questionnaire" onTab={props.onTab} tools={tools}>
      {student && comment ? (
        <div className={css['page']}>
          <Head classId={classId} student={student} dashboard={props.dashboard} />
          {/* Afresh for each student and report, so nothing open or copied carries over to another's. */}
          <CommentCard
            key={`${student.id}|${report}`}
            comment={comment}
            reports={reports}
            state={state}
            todayPage={props.todayPage}
          />
        </div>
      ) : (
        <NoStudent state={state} />
      )}
    </Reporting>
  );
}

/** ↑ and ↓ go through the list from anywhere on the page. */
function useArrows({ students, student, onStudent, onTab }: Props): void {
  useKeys(event => {
    if (!student || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest(TAKES_ARROWS)) return;
    event.preventDefault();
    const next = beside(students, student.id, event.key === 'ArrowDown' ? 1 : -1);
    if (next === 'print') onTab('progress');
    else if (next) onStudent(next.id);
  });
}

function NoStudent({ state }: { readonly state: ClassState }) {
  if (state === 'coming') return null;
  if (state === 'here') return <Nothing title={LABELS.noStudents} hint="" onTryAgain={null} />;
  return <Nothing title={LABELS.notLoaded} hint={LABELS.notLoadedHint} onTryAgain={trySavingAgain} />;
}

function ReportPicker(props: { classId: ClassId; reports: readonly Report[]; report: number }) {
  return (
    <span title={LABELS.reportTip}>
      <Picker
        label={LABELS.report}
        choices={props.reports.map(({ number, name }) => ({ id: String(number), name }))}
        chosen={String(props.report)}
        onChoose={number => showReport(props.classId, Number(number))}
      />
    </span>
  );
}

function Ready({ of }: { readonly of: readonly StudentComment[] }) {
  const { ready, all, isAll, words } = readyOf(of);
  return (
    <span className={css['ready']} data-all={isAll || undefined}>
      <progress aria-label={LABELS.studentsReady} aria-valuetext={words} value={ready} max={all} />
      {words}
    </span>
  );
}

function Head({ classId, student, dashboard }: { classId: ClassId; student: Student; dashboard: string }) {
  const supports = useDoor(() => readSupports(classId, student.id));
  return (
    <header className={css['head']}>
      <StudentPicture initials={student.initials} colour={student.colour} />
      <h1 className={css['name']}>{student.name}</h1>
      <p>
        {[student.pronouns, ...supports].filter(Boolean).map(fact => `${fact} · `)}
        <a href={dashboard}>{LABELS.studentDashboard}</a>
      </p>
    </header>
  );
}
