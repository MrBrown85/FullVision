import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Report } from '../../../data-api/reportComments.ts';
import { showReport } from '../../../data-api/reportComments.ts';
import type { Student } from '../../../data-api/students.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import type { ReadyCount } from '../model/comments.ts';
import type { NothingToRead } from '../model/empty.ts';
import { LABELS } from '../model/labels.ts';
import type { WriteCommentsPage } from '../model/page.ts';
import { CommentCard } from './CommentCard.tsx';
import { InPlace } from './InPlace.tsx';
import type { ReportingTab } from './Reporting.tsx';
import { Reporting } from './Reporting.tsx';
import { useKeys } from './useKeys.ts';
import css from './WriteComments.module.css';

/** Where an arrow key is the control's own. */
const TAKES_ARROWS = 'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]';

interface Props {
  readonly classId: ClassId;
  readonly page: WriteCommentsPage;
  /** This page in today's FullVision, which can do what this one can't yet. */
  readonly todayPage: string;
  readonly dashboard: string;
  readonly onStudent: (student: StudentId) => void;
  readonly onTab: (tab: ReportingTab) => void;
}

/** One student's comment for one report, and the way to the next. */
export function WriteComments(props: Props) {
  const { classId, page } = props;
  const { shown, reports, report } = page;
  useArrows(props);
  const tools = (
    <>
      <ReportPicker classId={classId} reports={reports} report={report} />
      {page.ready && <Ready {...page.ready} />}
      <a className={css['today']} href={props.todayPage}>
        {LABELS.writeAndApprove}
      </a>
    </>
  );
  return (
    <Reporting tab="questionnaire" onTab={props.onTab} tools={tools}>
      {shown ? (
        <div className={css['page']}>
          <Head student={shown.student} facts={shown.facts} dashboard={props.dashboard} />
          {/* Afresh for each student and report, so nothing open or copied carries over to another's. */}
          <CommentCard
            key={`${shown.student.id}|${report}`}
            comment={shown.comment}
            reports={reports}
            notKnown={page.empty}
            todayPage={props.todayPage}
          />
        </div>
      ) : (
        <NoStudent empty={page.empty} />
      )}
    </Reporting>
  );
}

/** ↑ and ↓ go through the list from anywhere on the page. */
function useArrows({ page: { shown }, onStudent, onTab }: Props): void {
  useKeys(event => {
    if (!shown || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest(TAKES_ARROWS)) return;
    event.preventDefault();
    const next = event.key === 'ArrowDown' ? shown.below : shown.above;
    if (next) onStudent(next);
    else if (event.key === 'ArrowDown') onTab('progress');
  });
}

/** The page with nobody to show. A student's name is its heading otherwise. */
export function NoStudent({ empty }: { readonly empty: NothingToRead }) {
  return (
    <div>
      <h1 className={css['title']}>{LABELS.writeComments}</h1>
      <InPlace empty={empty} />
    </div>
  );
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

function Ready({ ready, all, isAll, words }: ReadyCount) {
  return (
    <span className={css['ready']} data-all={isAll || undefined}>
      <progress aria-label={LABELS.studentsReady} aria-valuetext={words} value={ready} max={all} />
      {words}
    </span>
  );
}

function Head(props: { student: Student; facts: readonly string[]; dashboard: string }) {
  const { student } = props;
  return (
    <header className={css['head']}>
      <StudentPicture initials={student.initials} colour={student.colour} />
      <h1 className={css['name']}>{student.name}</h1>
      <p>
        {props.facts.map(fact => `${fact} · `)}
        <a href={props.dashboard}>{LABELS.studentDashboard}</a>
      </p>
    </header>
  );
}
