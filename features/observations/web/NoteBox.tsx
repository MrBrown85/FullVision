import type { KeyboardEvent } from 'react';
import { useId, useLayoutEffect, useState } from 'react';
import type { Line } from '../../../ui/Options.tsx';
import { Dot, optionId, Options } from '../../../ui/Options.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import type { Token } from '../model/shorthand.ts';
import { tokenAt } from '../model/shorthand.ts';
import type { Suggestion } from '../model/suggestions.ts';
import { lineOf, suggestedFor } from '../model/suggestions.ts';
import css from './NoteBox.module.css';
import { StarterLook } from './StarterLook.tsx';
import type { Writing } from './useNote.ts';

type SuggestedLine = Line & { readonly does: Suggestion };

function toLine(does: Suggestion): SuggestedLine {
  const { id, name } = lineOf(does);
  return { id, seek: '', look: lookOf(does) ?? name, does, isAside: does.does === 'edit' };
}

/** How a line looks, when it is more than its words. */
function lookOf(does: Suggestion) {
  switch (does.does) {
    case 'student':
      return (
        <>
          <StudentPicture {...does.student} isSmall />
          {does.student.name}
        </>
      );
    case 'tag':
      return (
        <>
          <Dot colour={does.tag.colour} />
          {does.tag.name}
        </>
      );
    case 'starter':
      return <StarterLook starter={does.starter} />;
    case 'newTag':
    case 'type':
    case 'edit':
      return null;
  }
}

/** The shorthand being typed, what it offers, and the line that is lit. */
function useSuggested(writing: Writing, onEditStarters: () => void) {
  const [token, setToken] = useState<Token | null>(null);
  const [moved, setMoved] = useState<number | null>(null);
  const offers = token && suggestedFor(token, writing.tags, writing.starters, writing.who.named);
  const lines = offers?.lines ?? [];
  const lit = moved ?? (offers?.isReady ? 0 : null);
  const see = (next: Token | null) => {
    setToken(next);
    setMoved(null);
  };
  const pick = (does: Suggestion | undefined) => {
    if (!token || !does) return;
    see(null);
    if (does.does === 'edit') onEditStarters();
    else writing.take(does, token);
  };
  /** Answers whether the key was the list's. */
  const press = (event: KeyboardEvent): boolean => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const isPick = (event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab';
    if (!offers) return false;
    if (step) setMoved(((lit ?? (step > 0 ? -1 : 0)) + step + lines.length) % lines.length);
    else if (isPick && lit !== null) pick(lines[lit]);
    else if (event.key === 'Escape') see(null);
    else return false;
    return true;
  };
  return { offers, lit, see, pick, press };
}

/** Where the note is typed, and what its shorthand offers. Return adds the observation; Shift and Return a line. */
export function NoteBox(props: {
  readonly writing: Writing;
  readonly hint?: string | undefined;
  readonly onEditStarters: () => void;
}) {
  const { hint = LABELS.whatNoticed } = props;
  const { box, written, problem, type, add } = props.writing;
  const { offers, lit, see, pick, press } = useSuggested(props.writing, props.onEditStarters);
  const id = useId();
  useLayoutEffect(() => {
    if (written.caret === null) return;
    box.current?.focus();
    box.current?.setSelectionRange(written.caret, written.caret);
  }, [box, written]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const isAdd = event.key === 'Enter' && !event.shiftKey;
    if (!press(event)) {
      if (!isAdd) return;
      add();
    }
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <div className={css['place']}>
      <textarea
        ref={box}
        rows={2}
        autoComplete="off"
        className={css['box']}
        aria-label={LABELS.note}
        aria-invalid={problem?.isBlank || undefined}
        aria-autocomplete="list"
        aria-controls={offers ? id : undefined}
        aria-activedescendant={offers ? optionId(id, lit) : undefined}
        placeholder={hint}
        value={written.draft.text}
        onChange={({ target }) => {
          const isDone = type(target.value, target.selectionStart);
          see(isDone ? null : tokenAt(target.value, target.selectionStart));
        }}
        onKeyDown={onKeyDown}
        onBlur={() => see(null)}
      />
      {offers && <Offers id={id} offers={offers} lit={lit} onPick={pick} />}
    </div>
  );
}

function Offers(props: {
  readonly id: string;
  readonly offers: NonNullable<ReturnType<typeof suggestedFor>>;
  readonly lit: number | null;
  readonly onPick: (does: Suggestion) => void;
}) {
  const { heading, note, lines } = props.offers;
  return (
    <div className={css['offers']} data-wide={lines.some(({ does }) => does === 'edit') || undefined}>
      {note && <p className={css['note']}>{note}</p>}
      <Options
        id={props.id}
        label={LABELS.suggestions}
        groups={[{ name: heading, lines: lines.map(toLine) }]}
        lit={props.lit}
        onPick={({ does }) => props.onPick(does)}
      />
    </div>
  );
}
