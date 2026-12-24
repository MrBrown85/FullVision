import { useEffect, useEffectEvent, useRef } from 'react';
import type { Spot } from '../../../ui/PickList.tsx';
import { PickList } from '../../../ui/PickList.tsx';
import { LABELS } from '../model/labels.ts';
import type { CommentBank } from '../model/offers.ts';
import css from './BankList.module.css';

const EDGE = 8;
const TALLEST = 340;

/** Under its button, or over it where there is more room there. It is placed in the window, less an edge. */
export function placeBy(button: Element): Spot {
  const { left, top, bottom } = button.getBoundingClientRect();
  const below = window.innerHeight - bottom;
  const at = { left: left - EDGE };
  const fits = below >= Math.min(top, TALLEST + 2 * EDGE);
  return fits ? { ...at, top: bottom - EDGE / 2 } : { ...at, bottom: window.innerHeight - top - EDGE / 2 };
}

/** Every kept comment in full, by level, to search and pick from. It is over the page and moves nothing in it, and goes
    when what is under it is scrolled away. */
export function BankList(props: {
  readonly levels: CommentBank['levels'];
  readonly at: Spot;
  readonly onPick: (text: string) => void;
  /** Opens the rubric to change them. */
  readonly onEdit?: () => void;
  /** `hasKeyboard`: it had the keyboard, which goes back to the comment. */
  readonly onClose: (hasKeyboard: boolean) => void;
}) {
  const over = useRef<HTMLDivElement>(null);
  const has = (part: EventTarget | null) => part instanceof Node && Boolean(over.current?.contains(part));
  const close = () => props.onClose(has(document.activeElement));
  const onMove = useEffectEvent(({ target }: Event) => !has(target) && close());
  useEffect(() => {
    const moved = (event: Event) => onMove(event);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    return () => {
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
    };
  }, []);
  const groups = linesOf(props.levels);
  const { onEdit } = props;
  const isEmpty = !groups.some(({ lines }) => lines.length);
  return (
    <div ref={over} className={css['over']} data-keys="question">
      <PickList
        label={LABELS.bank}
        at={props.at}
        width={520}
        search={isEmpty ? undefined : LABELS.searchBank}
        note={isEmpty ? LABELS.bankEmpty : undefined}
        groups={groups}
        foot={
          onEdit && (
            <button type="button" className={css['edit']} onClick={onEdit}>
              {LABELS.editComments}
            </button>
          )
        }
        onPick={({ id }) => props.onPick(id)}
        onClose={close}
      />
    </div>
  );
}

/** Each level's comments, whole, with how many students have it. */
const linesOf = (levels: CommentBank['levels']) =>
  levels.map(({ name, picks }) => ({
    name: name || null,
    lines: picks.map(({ text, count }) => ({
      id: text,
      seek: text,
      look: (
        <>
          <span className={css['words']}>{text}</span>
          <small className={css['count']}>{count}</small>
        </>
      ),
    })),
  }));
