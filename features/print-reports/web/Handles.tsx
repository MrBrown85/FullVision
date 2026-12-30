import type { ClipboardEvent, FocusEvent, KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { useAsItGoes } from '../../../ui/useAsItGoes.ts';
import { LABELS } from '../model/labels.ts';
import type { PartKey, WordedKey } from '../model/partList.ts';
import type { RowRef } from '../model/setup.ts';
import type { WordsAt } from '../model/wordsAt.ts';
import { placeName } from '../model/wordsAt.ts';
import css from './Handles.module.css';
import type { OnPage } from './onPage.ts';
import { useOnPage } from './onPage.ts';
import parts from './Parts.module.css';

/** − at the left of a row that can be left off. */
export function TakeOff({ part, row }: { readonly part: PartKey; readonly row: RowRef }) {
  const onPage = useOnPage();
  if (!onPage?.canTakeOff(part)) return null;
  return (
    <button
      type="button"
      className={css['takeOff']}
      aria-label={`Remove ${row.name} from the report`}
      title="Remove from the report"
      data-take-off={`${part}|${row.id}`}
      onClick={() => onPage.takeOff(part, row)}
    >
      −
    </button>
  );
}

/** The headings today's page renames where they print. */
const NAMED: readonly PartKey[] = [
  'proficiency',
  'assessments',
  'teacher-narrative',
  'self-assessment',
  'next-steps',
  'learner-dimensions',
  'student-reflection-learning',
  'student-reflection-habits',
  'text-block',
  'student-page',
  'parent-response',
];

/** A part's heading. Double-clicked, or with Enter, it is renamed for the class. */
export function PartTitle(props: { readonly of: PartKey; readonly title: string; readonly isContinued?: boolean }) {
  const { of, title } = props;
  const onPage = useOnPage();
  const [isRenaming, setIsRenaming] = useState(false);
  const shown = title + (props.isContinued ? ' (continued)' : '');
  const canRename = onPage !== null && NAMED.includes(of);
  const end = (text: string | null) => {
    setIsRenaming(false);
    if (text !== null && text.trim() !== title) onPage?.rename(of, text);
  };
  return (
    <h2 className={parts['title']}>
      {!canRename && shown}
      {canRename && isRenaming && <Rename title={title} onEnd={end} />}
      {canRename && !isRenaming && (
        <button
          type="button"
          className={css['heading']}
          title="Double-click or press Enter to rename"
          data-title-of={of}
          onDoubleClick={() => setIsRenaming(true)}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            setIsRenaming(true);
          }}
        >
          {shown}
        </button>
      )}
      {!props.isContinued && <GoneRows of={of} />}
    </h2>
  );
}

/** Beside a heading: how many of the part's rows are left off, and the way back. */
function GoneRows({ of }: { readonly of: PartKey }) {
  const gone = useOnPage()?.goneFrom(of);
  if (!gone) return null;
  if (!gone.show)
    return (
      <span className={css['gone']} data-note>
        {gone.words}
      </span>
    );
  return (
    <button type="button" className={css['gone']} aria-label={gone.label || undefined} onClick={gone.show}>
      {gone.words}
    </button>
  );
}

/** Return or a click away saves, Escape puts the heading back, and a blank one brings the first back. */
function Rename({ title, onEnd }: { readonly title: string; readonly onEnd: (text: string | null) => void }) {
  const isEnded = useRef(false);
  const typed = useRef<string | null>(null);
  const end = (text: string | null) => {
    if (!isEnded.current) onEnd(text);
    isEnded.current = true;
  };
  useAsItGoes(() => {
    if (typed.current !== null) end(typed.current);
  });
  return (
    <input
      className={css['rename']}
      aria-label={LABELS.heading}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- the teacher has just asked to type here
      autoFocus
      defaultValue={title}
      onFocus={event => event.currentTarget.select()}
      onChange={event => {
        typed.current = event.currentTarget.value;
      }}
      onBlur={event => end(event.currentTarget.value)}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Enter') end(event.currentTarget.value);
        if (event.key === 'Escape') end(null);
      }}
    />
  );
}

const NAMES: Readonly<Record<WordsAt['in'], string>> = {
  statement: 'Statement',
  prompt: 'The line under it',
  heading: 'Heading in the table',
  scale: 'Scale word',
  open: 'Question',
  checks: 'Item to tick',
  fields: 'Line to fill in',
  intro: 'Instructions',
  checkHead: 'Heading over the items to tick',
};

interface WordsProps {
  readonly of: WordedKey;
  readonly at: WordsAt;
  readonly text: string;
  /** As it prints, where that isn't as it is typed: with {name} filled in. */
  readonly printed?: string;
  readonly className?: string | undefined;
}

/** Words of a form. In One Student they are typed over where they print. */
export function FormWords(props: WordsProps) {
  const onPage = useOnPage();
  if (!onPage) return <span className={props.className}>{props.printed ?? props.text}</span>;
  return <TypedWords {...props} onPage={onPage} />;
}

const plain = (words: string | null): string => (words ?? '').replace(/\s+/g, ' ').trim();

/** `useAsItGoes`, answering with what to tell it is being typed. */
function useSavedAsItGoes(save: (typed: string) => void) {
  const typing = useRef<string | null>(null);
  useAsItGoes(() => {
    if (typing.current !== null) save(typing.current);
  });
  return (words: string | null) => {
    typing.current = words;
  };
}

function TypedWords({ of, at, text, printed = text, className, onPage }: WordsProps & { readonly onPage: OnPage }) {
  const isTyping = useSavedAsItGoes(typed => typed !== text.trim() && onPage.typed(of, at, typed));
  const onBlur = ({ currentTarget }: FocusEvent<HTMLElement>) => {
    isTyping(null);
    const typed = plain(currentTarget.textContent);
    const isNew = typed !== text.trim();
    // Its new words stay until the page is drawn with them. Blank ones give way to what was there first.
    if (!isNew || !typed) currentTarget.textContent = printed;
    if (isNew) onPage.typed(of, at, typed);
  };
  const onPaste = (event: ClipboardEvent<HTMLElement>) => {
    const pasted = event.clipboardData.getData('text/plain');
    if (at.in !== 'statement' || pasted.trim().split(/\r?\n/).length < 2) return;
    event.preventDefault();
    onPage.pasted(of, at, pasted);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      event.currentTarget.textContent = text;
      event.currentTarget.blur();
    } else onPage.pressed(of, at, event);
  };
  return (
    <span
      // The words are the element's own once drawn: React must not type over a teacher.
      key={printed}
      className={`${className ?? ''} ${css['words'] ?? ''}`}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      role="textbox"
      tabIndex={0}
      aria-label={NAMES[at.in]}
      data-words-at={`${of}|${placeName(at)}`}
      data-placeholder={at.in === 'prompt' ? 'Add the line under it' : undefined}
      onFocus={({ currentTarget }) => {
        if (printed !== text) currentTarget.textContent = text;
      }}
      onInput={({ currentTarget }) => isTyping(plain(currentTarget.textContent))}
      onBlur={onBlur}
      onPaste={onPaste}
      onKeyDown={onKeyDown}
    >
      {printed}
    </span>
  );
}
