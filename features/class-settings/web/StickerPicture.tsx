import type { ReactNode } from 'react';
import { useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import parts from './Parts.module.css';
import css from './StickerSheets.module.css';
import type { Stickers } from './StickerSheets.tsx';

const Arrow = (props: {
  readonly name: string;
  readonly to: PageStudent | undefined;
  readonly onTurn: (to: StudentId) => void;
}) => (
  <button
    type="button"
    aria-label={props.name}
    disabled={!props.to}
    onClick={() => props.to && props.onTurn(props.to.id)}
  >
    <Icon name="next" />
  </button>
);

/** One of the sheets as it prints, with New Code under it, and the choices beside it. With nobody picked yet, anyone's. */
export function StickerPicture(props: {
  readonly students: readonly PageStudent[];
  readonly stickers: Stickers;
  readonly sheet: (student: PageStudent) => ReactNode;
  readonly onPrintOne: (student: PageStudent) => void;
  readonly choices: ReactNode;
}) {
  const { students, stickers } = props;
  const [turnedTo, setTurnedTo] = useState<StudentId | null>(null);
  const found = students.findIndex(({ id }) => id === turnedTo);
  const at = Math.max(0, found);
  const student = students[at];
  if (!student) return <p>{PAGE_LABELS.noneToMake}</p>;
  const arrow = (name: string, to: number) => <Arrow name={name} to={students[to]} onTurn={setTurnedTo} />;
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
