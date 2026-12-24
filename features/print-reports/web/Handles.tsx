import type { ClipboardEvent, FocusEvent, KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { LABELS } from '../model/labels.ts';
import type { PartKey, WordedKey } from '../model/partList.ts';
import type { RowRef } from '../model/setup.ts';
import css from './Handles.module.css';
import type { WordsAt } from './onPage.ts';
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
    </h2>
  );
}

/** Return or a click away saves, Escape puts the heading back, and a blank one brings the first back. */
function Rename({ title, onEnd }: { readonly title: string; readonly onEnd: (text: string | null) => void }) {
  const isEnded = useRef(false);
  const end = (text: string | null) => {
    if (!isEnded.current) onEnd(text);
    isEnded.current = true;
  };
  return (
    <input
      className={css['rename']}
      aria-label={LABELS.heading}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- the teacher has just asked to type here
      autoFocus
      defaultValue={title}
      onFocus={event => event.currentTarget.select()}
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
const nameOf = (at: WordsAt): string => ('i' in at ? `${at.in}.${at.i}` : at.in);

interface WordsProps {
  readonly of: WordedKey;
  readonly at: WordsAt;
  readonly text: string;
  /** As it prints, where that isn't as it is typed: with {name} filled in. */
  readonly printed?: string;
  readonly className?: string | undefined;
}

/** Words of a form. In One Student they are typed over where they print. */
export function FormWords({ of, at, text, printed = text, className }: WordsProps) {
  const onPage = useOnPage();
  if (!onPage) return <span className={className}>{printed}</span>;
  const onBlur = ({ currentTarget }: FocusEvent<HTMLElement>) => {
    const typed = (currentTarget.textContent ?? '').replace(/\s+/g, ' ').trim();
    currentTarget.textContent = printed;
    if (typed !== text.trim()) onPage.typed(of, at, typed);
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
      event.currentTarget.textContent = text;
      event.currentTarget.blur();
    } else onPage.pressed(of, at, event.nativeEvent);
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
      data-words-at={`${of}|${nameOf(at)}`}
      data-placeholder={at.in === 'prompt' ? 'Add the line under it' : undefined}
      onFocus={({ currentTarget }) => {
        if (printed !== text) currentTarget.textContent = text;
      }}
      onBlur={onBlur}
      onPaste={onPaste}
      onKeyDown={onKeyDown}
    >
      {printed}
    </span>
  );
}
