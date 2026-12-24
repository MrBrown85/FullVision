import type { ClassId } from '../../../data-api/ids.ts';
import type { CategoryNotice, WeightedCategory } from '../../../data-api/percentSetup.ts';
import { dismissCategoryNotice, readCategoryNotice } from '../../../data-api/percentSetup.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import { noticeSaid, typedLine } from '../model/percentWords.ts';
import parts from './Parts.module.css';

/** Why the categories aren't the ones last typed or copied here, with what was typed to copy from. */
export function ChangedNotice(props: {
  readonly classId: ClassId;
  /** Typed in this edit, before another device's list came. */
  readonly typed: readonly WeightedCategory[];
  readonly onDismiss: () => void;
}) {
  const kept = useDoor(() => readCategoryNotice(props.classId));
  const here: CategoryNotice | null = props.typed.length
    ? { kind: 'changed', from: '', isRestCopied: false, typed: props.typed }
    : null;
  const notice = kept ?? here;
  if (!notice) return null;
  return (
    <Typed
      says={noticeSaid(notice)}
      lines={notice.typed.map(typedLine)}
      done={notice.kind === 'kept' ? LABELS.discardMine : LABELS.dismiss}
      onDone={() => {
        dismissCategoryNotice(props.classId);
        props.onDismiss();
      }}
    />
  );
}

export const Typed = (props: {
  readonly says: string;
  readonly lines: readonly string[];
  readonly done: string;
  readonly onDone: () => void;
}) => (
  <div role="status" className={parts['notice']}>
    <p>{props.says}</p>
    {props.lines.length > 0 && (
      <>
        <strong>{LABELS.whatYouTyped}</strong>
        <ul>
          {props.lines.map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </>
    )}
    <button type="button" className={parts['link']} onClick={props.onDone}>
      {props.done}
    </button>
  </div>
);
