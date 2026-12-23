import type { ComponentProps } from 'react';
import { useRef } from 'react';
import type { RowId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { GraderTold } from '../model/act.ts';
import { bankAdded, tooLong } from '../model/offers.ts';
import { CommentBox } from './CommentBox.tsx';
import { Offers } from './Offers.tsx';
import type { Grading } from './useGrader.ts';

interface Props extends ComponentProps<typeof CommentBox> {
  readonly grading: Grading;
  readonly cell: Cell;
  /** Null for the Overall Comment. */
  readonly rowId: RowId | null;
  readonly save: (text: string) => GraderTold | null;
  readonly hasOffers: boolean;
}

/** A comment's box, and under it what can be pressed instead of typing. A press is saved at once, with the keyboard back in
    the box. */
export function OfferedBox({ grading, cell, rowId, save, hasOffers, ...props }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  const { tell, typed } = grading;
  const { value } = props.box;
  const take = (text: string) => {
    const refused = tooLong(rowId, text);
    tell(refused ?? save(text));
    if (!refused) typed.drop();
    field.current?.focus();
  };
  return (
    <>
      <CommentBox ref={field} {...props} />
      {hasOffers && (
        <Offers
          cell={cell}
          rowId={rowId}
          typed={value}
          onTake={take}
          onAdd={() => {
            tell(bankAdded(cell, rowId, value));
            field.current?.focus();
          }}
        />
      )}
    </>
  );
}
