import type { ReactNode } from 'react';
import { useState } from 'react';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import parts from './Parts.module.css';
import css from './StickerSheets.module.css';
import type { Stickers } from './StickerSheets.tsx';

/** One student's sheet as it prints, with New Code under it, and the choices beside it. */
export function StickerPicture(props: {
  readonly students: readonly PageStudent[];
  readonly stickers: Stickers;
  readonly sheet: (student: PageStudent) => ReactNode;
  readonly onPrintOne: (student: PageStudent) => void;
  readonly choices: ReactNode;
}) {
  const { students, stickers } = props;
  const [turnedTo, setTurnedTo] = useState(0);
  const at = Math.min(turnedTo, students.length - 1);
  const student = students[at];
  if (!student) return <p>{PAGE_LABELS.noneToMake}</p>;
  const arrow = (name: string, to: number) => (
    <button type="button" aria-label={name} disabled={!students[to]} onClick={() => setTurnedTo(to)}>
      <Icon name="next" />
    </button>
  );
  return (
    <div className={css['body']}>
      <div className={css['picture']}>
        <div className={css['scaled']} role="img" aria-label={`Sticker sheet for ${student.name}`}>
          {props.sheet(student)}
        </div>
        <div className={css['turn']}>
          {arrow(PAGE_LABELS.previousSheet, at - 1)}
          <span aria-live="polite">
            Sheet {at + 1} of {students.length}
          </span>
          {arrow(PAGE_LABELS.nextSheet, at + 1)}
        </div>
        <button type="button" className={parts['outline']} onClick={() => stickers.renew(student)}>
          New Code for {student.firstName}
        </button>
        {stickers.renewed === student.id && (
          <button type="button" className={parts['main']} onClick={() => props.onPrintOne(student)}>
            Print {student.firstName}’s Sheet
          </button>
        )}
      </div>
      {props.choices}
    </div>
  );
}
