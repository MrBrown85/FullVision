import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { LONGEST_NOTE } from '../../../data-api/quizGrading.ts';
import type { AnswerNote } from '../../../data-api/quizMarks.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import css from './NoteBox.module.css';

/** How long after the last key it saves. */
const REST = 500;

interface Props {
  readonly label: string;
  readonly note: AnswerNote;
  /** Opened just now, so the cursor goes in it. */
  readonly isFirst: boolean;
  readonly onSave: (note: AnswerNote) => void;
}

/** What is typed, saved a moment after the last key, and when the box is left or goes. */
function useTyped({ label, note, isFirst: startsHere, onSave }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  const [onlyMe, setOnlyMe] = useState(note.onlyMe);
  const box = useRef<HTMLTextAreaElement>(null);
  useUnsaved(label, typed !== null);
  const save = () => {
    if (typed === null) return;
    onSave({ text: typed, onlyMe });
    setTyped(null);
  };
  const saveNow = useEffectEvent(save);
  const isFirst = useEffectEvent(() => startsHere);
  useEffect(() => {
    if (isFirst()) box.current?.focus();
    return () => saveNow();
  }, []);
  useEffect(() => {
    if (typed === null) return undefined;
    const timer = setTimeout(() => saveNow(), REST);
    return () => clearTimeout(timer);
  }, [typed]);
  const text = typed ?? note.text;
  const choose = (id: 'student' | 'me') => {
    const next = id === 'me';
    setOnlyMe(next);
    setTyped(null);
    if (text.trim()) onSave({ text, onlyMe: next });
  };
  return { box, text, onlyMe, setTyped, save, choose };
}

/** A comment on an answer, and who sees it: the student, unless it is switched to Only Me. */
export function NoteBox(props: Props) {
  const { box, text, onlyMe, setTyped, save, choose } = useTyped(props);
  return (
    <div className={css['note']}>
      <textarea
        ref={box}
        rows={2}
        maxLength={LONGEST_NOTE}
        aria-label={props.label}
        value={text}
        onChange={({ target }) => setTyped(target.value)}
        onBlur={save}
      />
      <Segments
        label={LABELS.commentSeenBy}
        kind="toggles"
        segments={[
          { id: 'student', name: LABELS.forTheStudent },
          { id: 'me', name: LABELS.onlyMe },
        ]}
        chosen={onlyMe ? 'me' : 'student'}
        onChoose={choose}
      />
    </div>
  );
}
