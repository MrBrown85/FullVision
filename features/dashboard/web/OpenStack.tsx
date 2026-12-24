import { useEffect, useEffectEvent, useRef } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import type { OpenStackShown, PageShown, StackShown } from '../model/inbox.ts';
import { readOpenStackShown, startAt } from '../model/inbox.ts';
import { LABELS } from '../model/labels.ts';
import { gradeFrom } from '../model/rollCall.ts';
import type { InboxActs } from './inboxActs.ts';
import { NotInMenu } from './NotInMenu.tsx';
import css from './OpenStack.module.css';
import { Sheet } from './Sheet.tsx';

declare module 'react' {
  interface CSSProperties {
    '--sheet'?: string;
  }
}

/** A stack spread where it stood: a page for each piece of work, the oldest first, then who has sent none. */
export function OpenStack(props: {
  readonly classId: ClassId;
  readonly says: StackShown;
  readonly height: number;
  readonly acts: InboxActs;
}) {
  const { classId, says, acts } = props;
  const { assessmentId, title } = says;
  const { pages, notIn } = useDoor(() => readOpenStackShown(classId, assessmentId));
  const list = useRef<HTMLUListElement>(null);
  // The keyboard goes to the first page.
  useEffect(() => {
    list.current?.querySelector('button')?.focus({ preventScroll: true });
    // In view whole: where it doesn't fit beside the stacks before it, they scroll off.
    const spread = list.current?.closest('section');
    spread?.parentElement?.scrollTo({ left: spread.offsetLeft - 4, behavior: 'instant' });
  }, [assessmentId]);
  useEscape(() => acts.open(null));
  const page = Math.max(80, Math.min(173, props.height - 204));
  return (
    <section
      className={css['spread']}
      data-moves={assessmentId}
      aria-label={`${title}: work to grade`}
      style={{ '--sheet': `${page}px` }}
    >
      <div className={css['head']}>
        <a href={acts.ways.workWall(assessmentId)}>{title}</a>
        <CloseButton label={LABELS.close} onClose={() => acts.open(null)} />
      </div>
      <div className={css['body']}>
        <ul ref={list} className={css['pages']}>
          {pages.map(each => (
            <li key={each.studentId}>
              <Page classId={classId} assessmentId={assessmentId} says={each} acts={acts} />
            </li>
          ))}
        </ul>
        {notIn.length > 0 && <NotIn classId={classId} assessmentId={assessmentId} names={notIn} acts={acts} />}
      </div>
    </section>
  );
}

/** Who has sent none. The heading opens Roll Call on the assessment. */
function NotIn(props: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly names: OpenStackShown['notIn'];
  readonly acts: InboxActs;
}) {
  const { classId, assessmentId, names, acts } = props;
  return (
    <div className={css['notIn']}>
      <h3>
        <button type="button" onClick={() => acts.showRollCall(assessmentId)}>
          {LABELS.notIn}
        </button>{' '}
        <span>{names.length}</span>
      </h3>
      <div className={css['names']}>
        {names.map(({ id, name, shortName }) => (
          <NotInMenu
            key={id}
            className={css['name']}
            spoken={name}
            onPaper={() => acts.markOnPaper(assessmentId, id)}
            onScan={from => acts.grade(gradeFrom(classId, assessmentId, id), from)}
          >
            {shortName}
          </NotInMenu>
        ))}
      </div>
    </div>
  );
}

function Page(props: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly says: PageShown;
  readonly acts: InboxActs;
}) {
  const { classId, assessmentId, says, acts } = props;
  const { studentId, sent, isLate } = says;
  return (
    <button
      type="button"
      className={css['page']}
      aria-label={says.spoken}
      onClick={event => acts.grade(startAt(classId, assessmentId, studentId), event.currentTarget)}
    >
      <span className={css['sheet']}>
        <Sheet classId={classId} assessmentId={assessmentId} says={says.sheet} name={says.name} />
        {says.pages && <span className={css['count']}>{says.pages}</span>}
      </span>
      <span className={css['who']}>{says.name}</span>
      <span className={css['when']}>
        {sent}
        {isLate && sent && ' · '}
        {isLate && <b>{LABELS.late}</b>}
      </span>
    </button>
  );
}

/** Escape, unless a menu or the grader over the page has taken it. */
function useEscape(close: () => void): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
    close();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
