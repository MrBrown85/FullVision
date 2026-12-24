import { useRef } from 'react';
import { LABELS } from '../model/labels.ts';
import type { WordedKey } from '../model/partList.ts';
import type { Words } from '../model/wording.ts';
import type { RowAt } from '../model/wordsAt.ts';
import { textAt } from '../model/wordsAt.ts';
import type { NewRow, WordsActs } from './onPage.ts';
import { useOnPage } from './onPage.ts';
import css from './RowTools.module.css';

interface Row {
  readonly of: WordedKey;
  readonly at: RowAt;
  readonly words: Words;
}

/** Beside a row in One Student: a handle to drag it by, and ⋯ with the rest. */
export function RowTools({ of, at, words }: Row) {
  const onPage = useOnPage();
  if (!onPage) return null;
  const drags = at.in === 'heading' || at.in === 'statement';
  return (
    <span className={css['tools']}>
      {drags && (
        <span className={css['grip']} aria-hidden data-grip={`${of}|${at.in}|${at.i}`} {...onPage.grip(of, at)}>
          ⠿
        </span>
      )}
      <button
        type="button"
        className={css['more']}
        aria-haspopup="menu"
        aria-label={`More for ${textAt(words, at).trim() || LABELS.blankLine}`}
        // The words being typed are saved by the press that opens the menu, not lost to it.
        onClick={event => onPage.openMenu(of, at, event.currentTarget)}
      >
        ⋯
      </button>
    </span>
  );
}

/** The + between two rows. Pointed at, it parts them and says what can be added there. */
export function AddBetween({ of, at, words }: Row) {
  const onPage = useOnPage();
  if (!onPage || of === 'parent-response' || onPage.newRow) return null;
  const group = words.items[at.i]?.group ?? '';
  const isLast = at.i === words.items.length - 1;
  const statement = { of, in: 'statement', i: at.in === 'heading' ? at.i : at.i + 1, group } as const;
  const question = { of, in: 'open', i: at.in === 'open' ? at.i + 1 : 0, group: '' } as const;
  const button = (name: string, act: () => void) => (
    <button type="button" tabIndex={-1} onClick={act}>
      {name}
    </button>
  );
  return (
    <span className={css['between']} data-between>
      <span className={css['plus']} aria-hidden>
        +
      </span>
      <span className={css['choices']}>
        {at.in !== 'open' && button(LABELS.addStatement, () => onPage.add(statement))}
        {at.in === 'statement' && button(LABELS.addHeading, () => onPage.addHeading(of, at.i + 1))}
        {(at.in === 'open' || (isLast && at.in === 'statement' && !words.open.length)) &&
          button(LABELS.addQuestion, () => onPage.add(question))}
      </span>
    </span>
  );
}

const HINTS: Readonly<Record<NewRow['in'], string>> = {
  statement: 'Type a statement',
  open: 'Type a question',
  checks: 'Type an item',
  fields: 'Type a label',
};

/** The row to type in, where it will go. */
export function NewWords({
  of,
  in: list,
  i,
}: {
  readonly of: WordedKey;
  readonly in: NewRow['in'];
  readonly i: number;
}) {
  const onPage = useOnPage();
  const row = onPage?.newRow;
  if (!onPage || row?.of !== of || row.in !== list || row.i !== i) return null;
  return <NewBox hint={HINTS[list]} onFill={onPage.fill} />;
}

function NewBox({ hint, onFill }: { readonly hint: string; readonly onFill: WordsActs['fill'] }) {
  /** Return fills it, and taking it off the page would fill it again. */
  const isFilled = useRef(false);
  const fill = (text: string, isByEnter: boolean) => {
    if (isFilled.current) return;
    isFilled.current = true;
    onFill(text.replace(/\s+/g, ' ').trim(), isByEnter);
  };
  return (
    <span
      className={css['new']}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      role="textbox"
      tabIndex={0}
      aria-label={hint}
      data-new-row
      data-placeholder={hint}
      onBlur={event => fill(event.currentTarget.textContent ?? '', false)}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') fill('', false);
        if (event.key !== 'Enter' || event.shiftKey) return;
        event.preventDefault();
        fill(event.currentTarget.textContent ?? '', true);
      }}
    />
  );
}
