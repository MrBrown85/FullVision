import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import type { Icon } from '../../../ui/Icon.tsx';
import type { Point } from '../../../ui/PointMenu.tsx';
import { PointMenu } from '../../../ui/PointMenu.tsx';
import { pointUnder } from '../../../ui/pointUnder.ts';
import { LABELS, WORDS } from '../model/labels.ts';
import type { WordedKey } from '../model/partList.ts';
import { moveStatement, runAt, runsOf } from '../model/wording.ts';
import type { RowAt } from '../model/wordsAt.ts';
import { isFirstOfRun, removeAt, textAt } from '../model/wordsAt.ts';
import type { WordsActs } from './onPage.ts';
import type { Soon } from './useSoon.ts';
import type { Wording } from './useWords.ts';
import { placeOf } from './useWords.ts';

interface Open {
  readonly of: WordedKey;
  readonly at: RowAt;
  readonly point: Point;
  readonly button: HTMLElement;
}

const NOUN = { open: 'Question', checks: 'Item', fields: 'Line' } as const;

const ICONS: Readonly<Record<string, ComponentProps<typeof Icon>['name']>> = {
  below: 'plus',
  heading: 'heading',
  up: 'arrowUp',
  down: 'arrowDown',
  to: 'folder',
  remove: 'trash',
  copy: 'arrowRight',
  reset: 'undo',
};

/** The runs Move To… lists have none: they are only names. */
const withIcon = <Line extends { readonly id: string }>(line: Line) => ({ ...line, icon: ICONS[line.id] });

/** What the class can do with a form's words besides changing them. */
export interface FormActs {
  readonly hasOtherClasses: boolean;
  /** Whether the class has words of its own for it. */
  readonly isOwn: (key: WordedKey) => boolean;
  readonly useElsewhere: (key: WordedKey) => void;
  readonly reset: (key: WordedKey) => void;
}

/** The ⋯ beside a row. */
export function useRowMenu(
  wording: Wording,
  rows: Pick<WordsActs, 'add' | 'addHeading'>,
  form: FormActs,
  soon: Soon,
): { readonly menu: ReactNode; readonly openMenu: WordsActs['openMenu'] } {
  const [open, setOpen] = useState<Open | null>(null);
  const choose = (id: string) => {
    if (!open) return;
    const { of, at } = open;
    const words = wording.wordsOf(of);
    const said = textAt(words, at).trim() ? `“${textAt(words, at).trim()}”` : 'a blank line';
    const group = words.items[at.i]?.group ?? '';
    if (id === 'below' && at.in === 'statement') rows.add({ of, in: 'statement', i: at.i + 1, group });
    else if (id === 'below' && at.in !== 'heading') rows.add({ of, in: at.in, i: at.i + 1, group: '' });
    else if (id === 'heading') rows.addHeading(of, at.i);
    else if (id === 'up' || id === 'down') wording.move(of, at, id === 'up' ? -1 : 1);
    else if (id === 'remove')
      wording.save(of, removeAt(words, at), `Removed ${at.in === 'heading' ? 'the heading ' : ''}${said}`);
    else if (id === 'copy') form.useElsewhere(of);
    else if (id === 'reset') form.reset(of);
    else {
      const into = runAt(words.items, Number(id));
      wording.save(of, moveStatement(words, at.i, into.to, into.heading), `Moved ${said}`);
      const to = into.to > at.i ? into.to - 1 : into.to;
      soon({ find: placeOf(of, { in: 'statement', i: to }), words: textAt(words, at), isFlashed: true });
    }
  };
  const menu = open && (
    <PointMenu
      label={LABELS.moveTo}
      at={open.point}
      groups={linesFor(wording, form, open).map(group => group.map(withIcon))}
      isByKey
      onChoose={choose}
      onClose={() => {
        setOpen(null);
        open.button.focus({ preventScroll: true });
      }}
    />
  );
  const openMenu: WordsActs['openMenu'] = (of, at, button) => setOpen({ of, at, button, point: pointUnder(button) });
  return { menu, openMenu };
}

function linesFor(wording: Wording, form: FormActs, { of, at }: Open) {
  const words = wording.wordsOf(of);
  const both = [
    ...(form.hasOtherClasses ? [{ id: 'copy', name: WORDS.useElsewhere }] : []),
    ...(form.isOwn(of) ? [{ id: 'reset', name: LABELS.resetWording }] : []),
  ];
  const groups =
    at.in === 'heading' ? headingLines() : at.in === 'statement' ? statementLines() : listLines(NOUN[at.in]);
  return [...groups, both].filter(({ length }) => length > 0);

  function headingLines() {
    const isEmpty = !words.items[at.i]?.label.trim();
    return [
      [
        { id: 'up', name: LABELS.moveHeadingUp },
        { id: 'down', name: LABELS.moveHeadingDown },
      ],
      [{ id: 'remove', name: isEmpty ? LABELS.removeHeading : WORDS.keepStatements }],
    ];
  }
  function statementLines() {
    const own = runAt(words.items, at.i).from;
    const others = runsOf(words.items).filter(({ from }) => from !== own);
    const to = others.map(({ from, heading }) => ({ id: String(from), name: heading || LABELS.noHeading }));
    return [
      [
        { id: 'below', name: LABELS.addStatementBelow },
        ...(isFirstOfRun(words, at.i) ? [] : [{ id: 'heading', name: LABELS.startHeading }]),
      ],
      [
        { id: 'up', name: LABELS.moveUp },
        { id: 'down', name: LABELS.moveDown },
        ...(to.length ? [{ id: 'to', name: LABELS.moveTo, lines: [to] }] : []),
      ],
      [{ id: 'remove', name: LABELS.removeStatement }],
    ];
  }
}

const listLines = (noun: (typeof NOUN)[keyof typeof NOUN]) => [
  [{ id: 'below', name: `Add ${noun === 'Item' ? 'an' : 'a'} ${noun} Below` }],
  [
    { id: 'up', name: LABELS.moveUp },
    { id: 'down', name: LABELS.moveDown },
  ],
  [{ id: 'remove', name: `Remove ${noun}` }],
];
