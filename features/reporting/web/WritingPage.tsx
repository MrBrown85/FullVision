import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { onReviewRead } from '../../../data-api/ownSentences.ts';
import { readReportRoster } from '../../../data-api/reportRoster.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { approve } from '../model/act.ts';
import { stopsApproval } from '../model/checks.ts';
import type { Desk } from '../model/desk.ts';
import { isNewerWaiting, readDesk, readShown, settlePronouns } from '../model/desk.ts';
import { sheetOf } from '../model/lines.ts';
import type { WriteCommentsPage } from '../model/page.ts';
import type { BoxKey } from '../model/parts.ts';
import { isReviewReady, nextToApprove, noteApproved } from '../model/review.ts';
import type { BankOpened } from './BankSheet.tsx';
import { BankSheet } from './BankSheet.tsx';
import type { OpenBoxes } from './Boxes.tsx';
import { Boxes } from './Boxes.tsx';
import { CommentCard } from './CommentCard.tsx';
import { OwnBox } from './OwnBox.tsx';
import { Reporting } from './Reporting.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';
import { goToSettle } from './settle.ts';
import { SourcesSheet } from './SourcesSheet.tsx';
import { Toolbar } from './Toolbar.tsx';
import { isUnderSheet, useKeys } from './useKeys.ts';
import { useTelling } from './useTelling.tsx';
import type { PageProps } from './WriteComments.tsx';
import css from './WriteComments.module.css';
import { WritingContext } from './writing.ts';

interface Props extends PageProps {
  readonly shown: NonNullable<WriteCommentsPage['shown']>;
  readonly open: OpenBoxes;
  readonly onOpen: (open: OpenBoxes) => void;
}

/** One student's comment for one report, beside the boxes. */
export function WritingPage(props: Props) {
  const { classId, shown, page } = props;
  const { report } = page;
  const place = { classId, studentId: shown.student.id, report };
  const desk = useDoor(() => readShown({ classId, studentId: shown.student.id, report }));
  const isOld = Boolean(desk?.oldPronouns);
  useEffect(() => {
    if (isOld) settlePronouns({ classId, studentId: shown.student.id, report });
  }, [isOld, classId, shown.student.id, report]);
  return desk && <Written {...props} desk={desk} place={place} />;
}

type Sheet = 'sources' | 'review' | BankOpened;

function Written(props: Props & { readonly desk: Desk; readonly place: CommentPlace }) {
  const { page, shown } = props;
  // Read again here, so what this draws as typing ends has the words just typed.
  const desk = useDoor(() => readShown(props.place)) ?? props.desk;
  const { message, ...telling } = useTelling();
  const [lit, light] = useState('');
  const [picked, setPicked] = useState<BoxKey | null>(null);
  const [tab, setTab] = useState('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [owning, setOwning] = useState<number | null>(null);
  const doing = useDoing(props, tab, setSheet);
  const writing = {
    desk,
    sheet: sheetOf(desk),
    ...telling,
    lit,
    light,
    picked,
    openBank: (part: BankOpened['part'], step = '') => setSheet({ part, gap: null, step }),
    openGrader: props.openGrader,
    addToBank: setOwning,
    studentName: shown.student.firstName || shown.student.name,
  };
  return (
    <WritingContext value={writing}>
      <Reporting
        tab="questionnaire"
        onTab={props.onTab}
        tools={<Toolbar classId={props.classId} page={page} doing={doing} />}
      >
        <div className={css['page']}>
          <Boxes {...props} {...shown} onPick={setPicked} />
          <div className={css['comment']}>
            <CommentCard
              comment={shown.comment}
              reports={page.reports}
              tab={tab}
              onTab={setTab}
              onBank={(part, gap) => setSheet({ part, gap, step: '' })}
            />
            <Keeping at={owning} onClose={() => setOwning(null)} />
          </div>
        </div>
        <Sheets {...props} desk={desk} sheet={sheet} onClose={() => setSheet(null)}>
          {message}
        </Sheets>
      </Reporting>
    </WritingContext>
  );
}

/** A sentence of the comment for My Bank, by its place. It was selected as it was typed. */
const Keeping = ({ at, onClose }: { readonly at: number | null; readonly onClose: () => void }) =>
  at !== null && <OwnBox key={at} at={at} onClose={onClose} />;

/** The sheet that is open, and the message, which is drawn in the Comment Bank while that is over the page. */
function Sheets(
  props: Props & {
    readonly desk: Desk;
    readonly sheet: Sheet | null;
    readonly onClose: () => void;
    readonly children: ReactNode;
  },
) {
  const { sheet, desk, classId, page, onClose } = props;
  const order = useDoor(() => readReportRoster(classId, page.report)).map(({ id }) => id);
  const report = page.reports.find(({ number }) => number === page.report)?.name ?? '';
  if (sheet !== null && typeof sheet === 'object') {
    return (
      <BankSheet opened={sheet} onClose={onClose}>
        {props.children}
      </BankSheet>
    );
  }
  return (
    <>
      {sheet === 'sources' && <SourcesSheet desk={desk} report={report} onClose={onClose} />}
      {sheet === 'review' && <ReviewSheet of={{ classId, report: page.report }} order={order} onClose={onClose} />}
      {props.children}
    </>
  );
}

/** What the bar does. Approve and Next is ⌘ Return too. With every comment approved it goes on to Print Reports. */
function useDoing(
  props: Props & { readonly desk: Desk; readonly place: CommentPlace },
  tab: string,
  open: (sheet: 'review' | 'sources') => void,
) {
  const { page, desk, ways } = props;
  const offer = useReview(props, () => open('review'));
  const isDone = page.ready?.isAll === true && !stopsApproval(desk);
  const onApprove = () => {
    if (isDone) props.onTab('progress');
    else approveNow(props, offer);
  };
  // An earlier report's comment is not the one that would be approved.
  useKeys(event => {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || tab) return;
    if (isUnderSheet()) return;
    event.preventDefault();
    if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
    if (!isNewerWaiting(props.place)) onApprove();
  });
  return { isDone, onApprove, onSources: () => open('sources'), onEdit: ways.editStudent };
}

/** Opens Suggested for Your Bank once every comment is approved: after the last, or on coming back to the class. */
function useReview({ classId, page: { report } }: Props, onReady: () => void) {
  const offer = (isJustDone: boolean) => {
    if (isReviewReady(classId, report, readReportRoster(classId, report), isJustDone)) onReady();
  };
  const first = useEffectEvent(offer);
  useEffect(() => {
    let isHere = true;
    onReviewRead({ classId, report }, () => {
      if (isHere) first(false);
    });
    return () => {
      isHere = false;
    };
  }, [classId, report]);
  return offer;
}

/** Saves the approval and opens the next student without one, or goes to what stops it. */
function approveNow(props: Props & { readonly place: CommentPlace }, offer: (isJustDone: boolean) => void): void {
  const { place, shown, onStudent } = props;
  const answer = approve(place);
  if (answer !== 'approved') {
    if (answer) goToSettle(answer);
    return;
  }
  const approved = readDesk(place);
  if (approved) noteApproved(approved, shown.student);
  const next = nextToApprove(
    place.classId,
    place.report,
    readReportRoster(place.classId, place.report),
    place.studentId,
  );
  if (next) onStudent(next);
  else offer(true);
}
