import { useEffect, useId, useRef, useState } from 'react';
import type { NewStarter } from '../../../data-api/observations.ts';
import { Answers, Box } from '../../../ui/Box.tsx';
import { starterOf } from '../model/draft.ts';
import { contextName, typeName } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { forWhom } from '../model/note.ts';
import { Dot } from './Options.tsx';
import css from './SaveStarter.module.css';
import type { Writing } from './useNote.ts';

/** Keeps the note as a sentence starter, with its type, context and tags. The note itself waits for Add. */
export function SaveStarter({ writing, onClose }: { readonly writing: Writing; readonly onClose: () => void }) {
  const { who, tags, written } = writing;
  const [from] = useState(() => starterOf(written.draft));
  const [text, setText] = useState(from.text);
  const box = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => box.current?.focus(), []);
  const starter: NewStarter = { ...from, text: text.trim() };
  const answer = (isYes: boolean) => {
    if (isYes && !starter.text) return box.current?.focus();
    onClose();
    if (isYes) writing.saveStarter(starter);
  };
  return (
    <Box title={LABELS.saveAsStarter} onClose={onClose}>
      <div className={css['inside']}>
        <label className={css['label']} htmlFor={id}>
          {LABELS.starter}
        </label>
        <textarea
          ref={box}
          id={id}
          rows={2}
          className={css['text']}
          value={text}
          onChange={event => setText(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            answer(true);
          }}
        />
        <p className={css['words']}>{LABELS.leaveOutNames}</p>
        <Sets starter={starter} tags={tags} />
        <p className={css['words']}>
          Saves to My Sentence Starters for all your classes. Your observation{forWhom(who.students)} isn’t added until
          you press Add.
        </p>
        <Answers yes={LABELS.saveStarter} no="Cancel" onAnswer={answer} />
      </div>
    </Box>
  );
}

function Sets({ starter, tags }: { readonly starter: NewStarter; readonly tags: Writing['tags'] }) {
  const { type, context, tagIds } = starter;
  if (!type && !context && !tagIds.length) return null;
  return (
    <div className={css['sets']}>
      <span className={css['setsName']}>It will set</span>
      {type && (
        <span className={css['pill']} data-type={type}>
          {typeName(type)}
        </span>
      )}
      {context && <span className={css['pill']}>{contextName(context)}</span>}
      {tagIds
        .flatMap(id => tags.find(tag => tag.id === id) ?? [])
        .map(({ id, name, colour }) => (
          <span key={id} className={css['tag']}>
            <Dot colour={colour} />
            {name}
          </span>
        ))}
    </div>
  );
}
