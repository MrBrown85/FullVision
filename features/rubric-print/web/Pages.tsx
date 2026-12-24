import type { ReactNode } from 'react';
import { useState } from 'react';
import { Picture } from '../../../ui/PrintBox.tsx';
import type { SheetSize } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import css from './Pages.module.css';

/** One page as it prints, with its margins, and the ways to the others. */
export function Pages({ pages, size }: { readonly pages: readonly ReactNode[]; readonly size: SheetSize }) {
  const [turnedTo, setTurnedTo] = useState(0);
  const at = Math.min(turnedTo, Math.max(0, pages.length - 1));
  return (
    <Picture
      page={
        pages.length > 0 && (
          <div className={css['page']} data-paper={size} aria-hidden>
            {pages[at]}
          </div>
        )
      }
      at={at}
      count={pages.length}
      words={pages.length ? `Page ${at + 1} of ${pages.length}` : LABELS.nothing}
      onTurn={setTurnedTo}
    />
  );
}
