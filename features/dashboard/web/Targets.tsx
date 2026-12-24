import { useEffect, useRef } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import type { WorkTarget } from '../model/inbox.ts';
import { readTargets } from '../model/inbox.ts';
import { LABELS } from '../model/labels.ts';
import css from './Targets.module.css';
import { useEscape } from './useEscape.ts';

/** The assessments work can be added to: press one, or drop files on it. A place to drop is dashed, and nothing else on
 * the page is. */
export function Targets(props: {
  readonly classId: ClassId;
  /** The one the files are over. */
  readonly over: string | null;
  /** Files are held: Another Assessment can't take them. */
  readonly isForFiles: boolean;
  /** Why the last press or drop added nothing. */
  readonly said: string;
  readonly others: string;
  readonly onPick: (assessmentId: AssessmentId) => void;
  /** Null when they are always here. */
  readonly onClose: (() => void) | null;
}) {
  const { classId, over, isForFiles, said, onPick, onClose } = props;
  const targets = useDoor(() => readTargets(classId));
  const list = useAsked(onClose);
  return (
    <div className={css['targets']}>
      <div className={css['head']}>
        <span className={css['for']}>{LABELS.addWorkFor}</span>
        <span className={css['said']} role="status">
          {said}
        </span>
        {onClose && <CloseButton label={LABELS.close} onClose={onClose} />}
      </div>
      {!targets.length && <p>{LABELS.noneTaking}</p>}
      <ul ref={list} aria-label={LABELS.addWorkFor}>
        {targets.map(target => (
          <li key={target.assessmentId}>
            <Place of={target} isOver={over === target.assessmentId} onPick={onPick} />
          </li>
        ))}
        {!isForFiles && (
          <li>
            <a className={css['target']} href={props.others}>
              <span aria-hidden="true" className={css['plus']}>
                +
              </span>
              <span className={css['title']}>{LABELS.anotherAssessment}</span>
            </a>
          </li>
        )}
      </ul>
    </div>
  );
}

/** Asked for by Add Work, they take the keyboard, and Escape shuts them. */
function useAsked(onClose: (() => void) | null) {
  const list = useRef<HTMLUListElement>(null);
  const isAsked = onClose !== null;
  useEffect(() => {
    if (isAsked) list.current?.querySelector<HTMLElement>('button, a')?.focus();
  }, [isAsked]);
  useEscape(onClose);
  return list;
}

const Place = (props: {
  readonly of: WorkTarget;
  readonly isOver: boolean;
  readonly onPick: (assessmentId: AssessmentId) => void;
}) => (
  <button
    type="button"
    className={css['target']}
    data-target={props.of.assessmentId}
    data-over={props.isOver || undefined}
    aria-label={props.of.spoken}
    onClick={() => props.onPick(props.of.assessmentId)}
  >
    <span className={css['title']}>{props.of.title}</span>
    {props.of.notIn && <span className={css['count']}>{props.of.notIn}</span>}
  </button>
);
