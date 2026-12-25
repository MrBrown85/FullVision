import type { ComponentProps, KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import type { RowId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Spot } from '../../../ui/PickList.tsx';
import type { GraderTold } from '../model/act.ts';
import { bankAdded, bankAt, greyAfter, sameAs, tooLong, withOffer } from '../model/offers.ts';
import { BankList, placeBy } from './BankList.tsx';
import { CommentBox } from './CommentBox.tsx';
import { Offers } from './Offers.tsx';
import type { Grading } from './useGrader.ts';
import type { BoxProps } from './useTyped.ts';

interface Props {
  readonly box: BoxProps;
  /** The box's own label, placeholder and the like. */
  readonly attributes: ComponentProps<'textarea'>;
  /** What it needs of the page it is on. */
  readonly grading: Pick<Grading, 'tell' | 'editRubric'> & { readonly typed: Pick<Grading['typed'], 'drop'> };
  readonly cell: Cell;
  /** Null for the Overall Comment. */
  readonly rowId: RowId | null;
  readonly save: (text: string) => GraderTold | null;
  readonly hasOffers: boolean;
}

/** What is offered for the box as it stands, and taking one: the text it puts there is saved at once. */
function useOffers({ grading, cell, rowId, save, hasOffers, box }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [list, setList] = useState<Spot | null>(null);
  const [pointed, setPointed] = useState('');
  const [hasAdded, setAdded] = useState(false);
  const { tell, typed } = grading;
  const { value } = box;
  const bank = hasOffers ? bankAt(cell, rowId, value) : null;
  const others = hasOffers && rowId && !value.trim() ? sameAs(cell, rowId) : [];
  // Until there are new words again, or the box is left.
  if (hasAdded && (!bank || bank.found)) setAdded(false);
  const focus = () => field.current?.focus({ preventScroll: true });
  const onClose = (hasKeyboard: boolean) => {
    setList(null);
    if (hasKeyboard) focus();
  };
  const put = (text: string) => {
    const refused = tooLong(text);
    tell(refused ?? save(text));
    if (!refused) typed.drop();
    setPointed('');
    onClose(true);
  };
  const onAdd = () => {
    const refused = bankAdded(cell, rowId, value);
    tell(refused);
    setAdded(!refused);
    focus();
  };
  const onEdit = () => {
    setList(null);
    grading.editRubric();
  };
  const onPick = (text: string) => put(withOffer(value, '', text));
  return {
    field,
    list: list && bank && { levels: bank.levels, at: list, onClose, onPick, onEdit },
    offers: {
      others,
      bank,
      isAdded: hasAdded && Boolean(bank?.isKept),
      isOpen: list !== null,
      pointed,
      onOpen: (button: Element) => (list ? onClose(true) : setList(placeBy(button))),
      onPoint: setPointed,
      onPick: (text: string) => put(withOffer(value, bank?.found ?? '', text)),
      onAdd,
    },
  };
}

/** A comment's box, and under it what can be pressed instead of typing, with the keyboard then back in the box. The one
    pointed at, or reached with ↓, shows whole in grey while the box is empty, and Enter takes it. */
export function OfferedBox(props: Props) {
  const { hasOffers, box, attributes } = props;
  const { field, list, offers } = useOffers(props);
  const { others, bank, pointed, onPoint, onPick } = offers;
  const grey = box.value ? '' : pointed;
  const onKeyDown = (event: KeyboardEvent) => {
    if (box.value || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
    const texts = [...others, ...(bank?.offers ?? [])].map(({ text }) => text);
    const next = greyAfter(event.key, grey, texts);
    if (next === null && !(grey && event.key === 'Enter')) return;
    event.preventDefault();
    if (next === null) onPick(grey);
    else onPoint(next);
  };
  const leave = () => {
    onPoint('');
    box.onBlur();
  };
  const type: typeof box.onChange = event => {
    onPoint('');
    box.onChange(event);
  };
  return (
    <>
      <CommentBox
        {...attributes}
        ref={field}
        box={{ value: box.value, onChange: type, onBlur: leave }}
        grey={grey}
        onKeyDown={onKeyDown}
      />
      {hasOffers && <Offers {...offers} />}
      {list && <BankList {...list} />}
    </>
  );
}
