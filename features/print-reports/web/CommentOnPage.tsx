import type { ReactNode, RefObject } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { changesIn, changeWords } from '../model/commentChange.ts';
import { LABELS, WORDS } from '../model/labels.ts';
import type { Student } from '../../../data-api/students.ts';
import css from './CommentOnPage.module.css';
import type { Comments } from './useComments.ts';

type Pane = RefObject<HTMLDivElement | null>;

/** Where the comment stands in the pages, as they scroll. Read again after every draw. */
function usePlace(pane: Pane, at: RefObject<HTMLElement | null>, side: 'over' | 'above'): void {
  useLayoutEffect(() => {
    const [room, box] = [pane.current, at.current];
    const comment = room?.querySelector('[data-comment]')?.getBoundingClientRect();
    if (!room || !box || !comment) return;
    const edge = room.getBoundingClientRect();
    const left = comment.left - edge.left + room.scrollLeft;
    const top = comment.top - edge.top + room.scrollTop;
    // Never narrower than can be read, however small the page is shown.
    if (side === 'over') box.style.width = `${Math.max(comment.width, 560)}px`;
    const most = room.scrollLeft + room.clientWidth - box.offsetWidth - 8;
    box.style.left = `${Math.max(room.scrollLeft + 8, Math.min(left, most))}px`;
    box.style.top = `${Math.max(0, side === 'over' ? top - 34 : top - box.offsetHeight - 12)}px`;
  });
}

/** The words. The box is as tall as they are, and the keyboard is put at their end. */
function Typing(props: {
  readonly words: string;
  readonly onType: (words: string) => void;
  readonly onCancel: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const at = box.current;
    if (!at) return;
    at.style.height = 'auto';
    at.style.height = `${Math.max(80, at.scrollHeight)}px`;
  }, [props.words]);
  useEffect(() => {
    const at = box.current;
    at?.focus({ preventScroll: true });
    at?.setSelectionRange(at.value.length, at.value.length);
    at?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <textarea
      ref={box}
      spellCheck
      aria-label={LABELS.comment}
      value={props.words}
      onChange={event => props.onType(event.target.value)}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key !== 'Escape') return;
        event.preventDefault();
        props.onCancel();
      }}
    />
  );
}

/** A press or Tab outside it. */
function useLeave(box: RefObject<HTMLElement | null>, onLeave: () => void): void {
  const leave = useEffectEvent((event: Event) => {
    if (event.target instanceof Node && !box.current?.contains(event.target)) onLeave();
  });
  useEffect(() => {
    const left = (event: Event) => leave(event);
    document.addEventListener('pointerdown', left, true);
    document.addEventListener('focusin', left);
    return () => {
      document.removeEventListener('pointerdown', left, true);
      document.removeEventListener('focusin', left);
    };
  }, []);
}

/** The editor over the comment. A click or Tab away finishes, Escape drops what was typed since it opened. */
export function CommentEditor(props: {
  readonly pane: Pane;
  readonly comments: Comments;
  readonly student: Student;
  /** Null when nobody else is without a comment. */
  readonly onNext: (() => void) | null;
}) {
  const { pane, comments, student, onNext } = props;
  const saved = comments.savedOf(student.id);
  const [typed, setTyped] = useState(comments.draftOf(student.id) ?? saved);
  const box = useRef<HTMLDivElement>(null);
  usePlace(pane, box, 'over');
  useLeave(box, () => comments.end(typed));
  return (
    <div ref={box} className={css['editor']} role="group" aria-label={`Edit ${student.shortName}’s comment`}>
      <p className={css['bar']}>
        <b>
          {LABELS.teacherComment} · {student.name}
        </b>
        <span aria-live="polite">{changeWords(saved, typed)}</span>
      </p>
      <Typing
        words={typed}
        onType={words => {
          setTyped(words);
          comments.type(words);
        }}
        onCancel={() => {
          comments.end(null);
          pane.current?.querySelector<HTMLElement>('[data-edit-comment]')?.focus({ preventScroll: true });
        }}
      />
      <p className={css['bar']}>
        <span>{WORDS.editing}</span>
        {onNext && (
          <button type="button" onClick={() => comments.end(typed, onNext)}>
            {LABELS.nextWithout} ›
          </button>
        )}
      </p>
    </div>
  );
}

/** Save your changes? The changes stay, marked on the page, when it is closed without an answer. */
export function CommentQuestion(props: {
  readonly pane: Pane;
  readonly comments: Comments;
  readonly student: Student;
}) {
  const { pane, comments, student } = props;
  const { id, shortName } = student;
  const box = useRef<HTMLDivElement>(null);
  usePlace(pane, box, 'above');
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const close = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) comments.closeQuestion();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => close(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const change = changeWords(comments.savedOf(id), comments.draftOf(id) ?? '');
  const again = comments.isApproved(id) ? ', and the comment will need approving again.' : '.';
  return (
    <div ref={box} className={css['question']} role="group" aria-label={`Save your changes to ${shortName}’s comment?`}>
      <p>
        <b>Save your changes to {shortName}’s comment?</b>
        {comments.asking?.why} {change}. It saves to {shortName} in Write Comments too{again}
      </p>
      <button
        type="button"
        className={css['answer']}
        onClick={() => comments.edit(id, false, comments.asking?.after ?? null)}
      >
        {LABELS.keepEditing}
      </button>
      <button type="button" className={css['answer']} onClick={() => comments.discard(id)}>
        {LABELS.discard}
      </button>
      <button type="button" data-first className={css['save']} onClick={() => comments.save(id)}>
        {LABELS.save}
      </button>
    </div>
  );
}

/** Round the comment where it prints: a click on it opens the editor, and what isn't saved is marked over it. */
export function CommentFrame(props: {
  readonly comments: Comments;
  readonly student: Student;
  readonly children: ReactNode;
}) {
  const { comments, student, children } = props;
  // The editor is over it while they are typed.
  const draft = comments.editing ? null : comments.draftOf(student.id);
  return (
    <div className={css['frame']} data-changed={draft !== null || undefined}>
      {children}
      <button
        type="button"
        className={css['open']}
        data-edit-comment
        aria-label={`Edit ${student.shortName}’s comment`}
        onClick={() => comments.edit(student.id)}
      />
      {draft !== null && (
        <>
          <p className={css['unsaved']}>
            Unsaved changes ·{' '}
            <button type="button" onClick={() => comments.save(student.id)}>
              {LABELS.save}
            </button>{' '}
            ·{' '}
            <button type="button" onClick={() => comments.discard(student.id)}>
              {LABELS.discard}
            </button>
          </p>
          <p className={css['changes']} aria-hidden>
            {changesIn(comments.savedOf(student.id), draft).map(({ kind, text }, i) =>
              kind === 'same' ? text : kind === 'added' ? <ins key={i}>{text}</ins> : <del key={i}>{text}</del>,
            )}
          </p>
        </>
      )}
    </div>
  );
}
