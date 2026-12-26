import type { Change } from '../model/checks.ts';
import { keepAsIs, takeNewSentence } from '../model/act.ts';
import { nowTrueOf } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import css from './ChangeCard.module.css';
import { useWriting } from './writing.ts';

/** What a sentence says, what is true now, and the teacher's choice of the two. `all`: the changes it is one of. */
export function ChangeCard(props: { readonly change: Change; readonly all: readonly Change[]; readonly note: string }) {
  const { change, all } = props;
  const { desk, tell } = useWriting();
  const { isApproved } = desk;
  const isGrade = change.kind === 'grade';
  const now = nowTrueOf(change);
  const useTip = isApproved ? LABELS.useNewApprovedTip : LABELS.useNewTip;
  return (
    <div className={css['card']} data-change>
      <p className={css['line']}>
        <span className={css['label']}>{isApproved ? LABELS.approved : LABELS.written}</span>
        <span className={css['was']}>{change.before}</span>
      </p>
      <p className={css['line']}>
        <span className={css['label']}>{LABELS.nowTrue}</span>
        <span className={now ? css['now'] : css['none']}>{now || LABELS.bestLeftOut}</span>
      </p>
      <div className={css['foot']}>
        {props.note && <span className={css['note']}>{props.note}</span>}
        <button
          type="button"
          className={css['keep']}
          title={isApproved ? LABELS.keepAsApprovedTip : LABELS.keepAsWrittenTip}
          onClick={() => keepAsIs(desk, change)}
        >
          {isApproved ? LABELS.keepAsApproved : LABELS.keepAsWritten}
        </button>
        <button
          type="button"
          className={css['use']}
          title={isGrade ? LABELS.removeItTip : useTip}
          onClick={() => tell(takeNewSentence(desk, change, all))}
        >
          {isGrade ? LABELS.removeIt : LABELS.useNew}
        </button>
      </div>
    </div>
  );
}
