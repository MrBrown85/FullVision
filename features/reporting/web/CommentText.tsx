import type { KeyboardEvent } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { keepUnsaved } from '../../../data-api/saving.ts';
import { useWritingKept } from '../../../data-api/useDoor.ts';
import { dropTyped, endTyping, saveTyped } from '../model/act.ts';
import type { Desk } from '../model/desk.ts';
import { beginTyping } from '../model/desk.ts';
import { LABELS } from '../model/labels.ts';
import { gapsIn } from '../model/lines.ts';
import css from './CommentText.module.css';
import { OwnFromSelection } from './OwnFromSelection.tsx';
import { useTall } from './useTall.ts';
import { useWriting } from './writing.ts';

/** How long typing rests before it is saved, in milliseconds. */
const REST = 600;

/** The comment, to read as its sentences or to type in. A press opens it at that place. `onCaret`: where the teacher last
    was, in characters. `isNothing`: there is nothing to draft from, so nothing asks for Generate. */
export function CommentText(props: { readonly onCaret: (at: number) => void; readonly isNothing: boolean }) {
  const { desk } = useWriting();
  const [from, setFrom] = useState<number | null>(null);
  if (from !== null) return <Typing from={from} onCaret={props.onCaret} onDone={() => setFrom(null)} />;
  return desk.words ? <Reading onType={setFrom} /> : <Empty isNothing={props.isNothing} onType={() => setFrom(0)} />;
}

function Empty({ isNothing, onType }: { readonly isNothing: boolean; readonly onType: () => void }) {
  return (
    <button type="button" className={css['empty']} onClick={onType}>
      <strong>{LABELS.noComment}</strong>
      {!isNothing && <span>{LABELS.noCommentHint}</span>}
    </button>
  );
}

/** How far into the words a press fell. */
function pressedAt(words: HTMLElement): number | null {
  const chosen = getSelection();
  if (!chosen?.anchorNode || !words.contains(chosen.anchorNode)) return null;
  const range = document.createRange();
  range.setStart(words, 0);
  range.setEnd(chosen.anchorNode, chosen.anchorOffset);
  return range.toString().length;
}

/** Each sentence lights with its line in its box. */
function Reading({ onType }: { readonly onType: (at: number) => void }) {
  const { desk, sheet, lit, light, picked } = useWriting();
  const press = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    onType(desk.words.length);
  };
  const gaps = gapsIn(desk.words, sheet.lines);
  return (
    <div
      className={css['read']}
      role="textbox"
      aria-multiline="true"
      tabIndex={0}
      aria-label={LABELS.typeLabel}
      title={LABELS.clickToType}
      data-picked={picked ?? undefined}
      onClick={event => onType(pressedAt(event.currentTarget) ?? desk.words.length)}
      onKeyDown={press}
    >
      {sheet.lines.map((line, i) => (
        <span key={line.key}>
          {gaps[i]}
          <span
            className={css['sentence']}
            data-lit={lit === line.key || undefined}
            data-picked={(picked !== null && line.box === picked) || undefined}
            data-last={line.isInLastReport || undefined}
            onPointerEnter={() => light(line.key)}
            onPointerLeave={() => light('')}
          >
            {line.text}
          </span>
        </span>
      ))}
    </div>
  );
}

/** Saved each time typing rests, always to the comment it was opened on, and read back into sentences as it ends. */
function Typing(props: { readonly from: number; readonly onCaret: (at: number) => void; readonly onDone: () => void }) {
  const { tell, desk } = useWriting();
  const [begun] = useState(desk);
  useEffect(() => beginTyping(begun), [begun]);
  const [text, setText] = useState(begun.words);
  const box = useTypingBox(props.from, text);
  useWritingKept('comment', text);
  const isOver = useRef(false);
  const end = (isKept: boolean) => {
    if (isOver.current) return;
    isOver.current = true;
    props.onCaret(box.current?.selectionStart ?? text.length);
    if (isKept) tell(endTyping(begun, text));
    else dropTyped(begun);
    props.onDone();
  };
  useSaved(begun, text, isOver);
  const press = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    end(false);
  };
  return (
    <>
      <textarea
        ref={box}
        rows={1}
        spellCheck
        className={css['type']}
        aria-label={LABELS.teacherComment}
        value={text}
        onChange={event => setText(event.target.value)}
        onKeyDown={press}
        onBlur={() => end(true)}
      />
      <OwnFromSelection box={box} text={text} />
    </>
  );
}

/** Opens with the cursor where the press was, and is as tall as its words. */
function useTypingBox(from: number, text: string) {
  const box = useTall(text);
  useLayoutEffect(() => {
    const at = Math.min(from, box.current?.value.length ?? 0);
    box.current?.focus({ preventScroll: true });
    box.current?.setSelectionRange(at, at);
  }, [box, from]);
  return box;
}

/** Saves once typing rests, and at once when the page goes: another student, another page, or a reload. */
function useSaved(begun: Desk, text: string, isOver: { readonly current: boolean }): void {
  const save = useEffectEvent(() => {
    if (!isOver.current) saveTyped(begun, text);
    keepUnsaved('comment', false);
  });
  useEffect(() => {
    if (text === begun.words) return undefined;
    keepUnsaved('comment', true);
    const timer = setTimeout(() => save(), REST);
    return () => clearTimeout(timer);
  }, [text, begun]);
  useEffect(() => {
    const leave = () => save();
    addEventListener('pagehide', leave);
    return () => {
      removeEventListener('pagehide', leave);
      leave();
    };
  }, []);
}
