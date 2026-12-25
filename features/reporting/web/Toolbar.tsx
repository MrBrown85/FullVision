import type { ClassId } from '../../../data-api/ids.ts';
import type { Report } from '../../../data-api/reportComments.ts';
import { showReport } from '../../../data-api/reportComments.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import type { ReadyCount } from '../model/comments.ts';
import { LABELS } from '../model/labels.ts';
import type { WriteCommentsPage } from '../model/page.ts';
import css from './Toolbar.module.css';

/** What is in the bar beside the tabs. */
export function Toolbar(props: {
  readonly classId: ClassId;
  readonly page: WriteCommentsPage;
  /** What can be done with the comment on screen. Null while there is none. */
  readonly doing: {
    /** Nothing is left to approve: the button goes on to Print Reports. */
    readonly isDone: boolean;
    readonly onApprove: () => void;
    readonly onSources: () => void;
    readonly onEdit: () => void;
  } | null;
}) {
  const { page, doing } = props;
  return (
    <>
      <ReportPicker classId={props.classId} reports={page.reports} report={page.report} />
      <span className={css['end']}>
        {page.ready && <Ready {...page.ready} />}
        {doing && (
          <>
            <ActionMenu
              label={LABELS.more}
              actions={[
                { name: LABELS.editStudent, icon: 'edit', onChoose: doing.onEdit },
                { name: LABELS.sources, icon: 'info', onChoose: doing.onSources },
              ]}
            >
              <Icon name="more" />
            </ActionMenu>
            <button
              type="button"
              className={css['approve']}
              title={doing.isDone ? LABELS.toPrintTip : LABELS.approveTip}
              // The second press of a double would approve the next student's comment, unread.
              onClick={({ detail }) => detail < 2 && doing.onApprove()}
            >
              {doing.isDone ? LABELS.toPrint : LABELS.approve}
            </button>
          </>
        )}
      </span>
    </>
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
