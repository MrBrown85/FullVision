import { useEffect, useId, useRef, useState } from 'react';
import type { Action } from '../../../ui/ActionMenu.tsx';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { commentLeft } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { LABELS } from '../model/labels.ts';
import { Figures } from './Benchmark.tsx';
import css from './Foot.module.css';
import { OfferedBox } from './OfferedBox.tsx';
import type { Grading } from './useGrader.ts';

interface Props {
  readonly grading: Grading;
  readonly shown: GraderShown;
}

/** The Overall Comment, the grade so far and its Return, always in view. */
export function Foot({ isShort, ...props }: Props & { readonly isShort: boolean }) {
  const { cell, grade, show, returning, benchmark } = props.shown;
  return (
    <footer className={css['foot']} data-short={isShort || undefined}>
      <Comment key={cell.studentId} {...props} />
      <div className={css['row']} data-returns={Boolean(show || returning) || undefined}>
        {grade && (
          <p className={css['grade']}>
            {LABELS.grade}
            <span role="status" data-tone={grade.tone} data-level={grade.level}>
              {grade.words}
            </span>
          </p>
        )}
        {returning && <Returning returning={returning} onReturn={props.grading.onReturn} />}
      </div>
      {benchmark && <Figures figures={benchmark.foot} />}
    </footer>
  );
}

/** Its offers show while the keyboard is in it. */
function Comment({ grading, shown }: Props) {
  const { cell, comment } = shown;
  const id = useId();
  const [hasKeyboard, setKeyboard] = useState(false);
  if (!comment) return null;
  const leave = () => setKeyboard(false);
  const save = grading.saveTo(commentLeft);
  const box = grading.typed.boxOf('comment', comment.text, save, comment.savesAfter);
  return (
    <div
      className={css['comment']}
      onFocus={() => setKeyboard(true)}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (currentTarget.contains(relatedTarget)) return;
        // Gone at once, they would move Return out from under the press that took the keyboard.
        const isPressed = document.querySelector(':active') !== null;
        if (isPressed) window.addEventListener('pointerup', () => setTimeout(leave), { once: true });
        else leave();
      }}
    >
      <label htmlFor={id} className={css['label']}>
        {LABELS.overallComment}
      </label>
      <OfferedBox
        box={box}
        attributes={{ id, placeholder: comment.placeholder }}
        grading={grading}
        cell={cell}
        rowId={null}
        save={save}
        hasOffers={hasKeyboard}
      />
    </div>
  );
}

const ICONS: Readonly<Record<string, Action['icon']>> = {
  return: 'send',
  returnNext: 'send',
  revise: 'revise',
  takeBack: 'undo',
  takeBackRevision: 'undo',
};

interface ReturningProps {
  readonly returning: NonNullable<GraderShown['returning']>;
  readonly onReturn: Grading['onReturn'];
}

const lineOf = (
  { action, label }: ReturningProps['returning']['menu'][number],
  onReturn: Grading['onReturn'],
): Action => ({ name: label, icon: ICONS[action], onChoose: () => onReturn(action) });

/** Where the grade stands with the student, and Return or Take Back. */
function Returning({ returning, onReturn }: ReturningProps) {
  const { mark, words, stillSees, isReturned, button, menu } = returning;
  const isOnWords = menu.length > 0 && (isReturned || !button);
  const actions = menu.map(line => lineOf(line, onReturn));
  const isJoined = menu.length > 0 && !isOnWords;
  const stands = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // What was pressed is gone once it is done. The keyboard goes to the ▾ in its place, or to the words.
    if (document.activeElement !== document.body) return;
    (stands.current?.querySelector('button') ?? stands.current)?.focus();
  }, [button?.action, menu.length]);
  return (
    <>
      <div ref={stands} role="status" tabIndex={-1} className={css['stands']} data-returned={isReturned || undefined}>
        {mark && <span className={css['mark']}>{mark}</span>}
        {isOnWords ? (
          <ActionMenu label={words} actions={actions} opensUp>
            {words}
            <Icon name="chevron" />
          </ActionMenu>
        ) : (
          <span className={isReturned ? css['returned'] : undefined}>{words}</span>
        )}
        {stillSees && <p>{stillSees}</p>}
      </div>
      {button && (
        // Another button when it does something else: a press begun on one never lands on the other.
        <div key={button.action} className={css['return']}>
          <button
            type="button"
            className={css[button.isMain || button.isOff ? 'main' : 'other']}
            data-joined={isJoined || undefined}
            title={button.tip || undefined}
            disabled={button.isOff}
            // The second press of a double would return the next student's grade, unseen.
            onClick={({ detail }) => detail < 2 && onReturn(button.action)}
          >
            {button.label}
          </button>
          {isJoined && (
            <ActionMenu label={LABELS.moreReturn} actions={actions} isJoined opensUp>
              <Icon name="chevron" />
            </ActionMenu>
          )}
        </div>
      )}
    </>
  );
}
