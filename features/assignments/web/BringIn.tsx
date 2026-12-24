import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { readLastFrom, readOtherClasses } from '../../../data-api/otherClasses.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { readClass } from '../../../data-api/classes.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import type { BringAsked, BringIn as Brought, BringRow } from '../model/bringIn.ts';
import { askedOf, readBringIn, tickAllBrought, tickBrought } from '../model/bringIn.ts';
import { LABELS } from '../model/labels.ts';
import css from './BringIn.module.css';

/** The class shown, once its work is here. */
function useFrom(classId: ClassId) {
  const [asked, setAsked] = useState<BringAsked | null>(() => {
    const first = readLastFrom(classId) ?? readOtherClasses(classId)[0]?.id;
    return first ? askedOf(first) : null;
  });
  const [here, setHere] = useState<ClassId | null>(null);
  const from = asked?.from;
  useEffect(() => {
    if (!from) return undefined;
    let isGone = false;
    lookInClass(from).then(() => !isGone && setHere(from), reportError);
    return () => {
      isGone = true;
    };
  }, [from]);
  return { asked, setAsked, isHere: here === from };
}

/** Another class's work, to copy into this one. */
export function BringIn(props: {
  readonly classId: ClassId;
  readonly onAdd: (asked: BringAsked) => void;
  readonly onClose: () => void;
}) {
  const { classId, onAdd, onClose } = props;
  const { asked, setAsked, isHere } = useFrom(classId);
  const classes = useDoor(() => readOtherClasses(classId));
  const name = useDoor(() => readClass(classId)?.name ?? '');
  const brought = useDoor(() => (asked && isHere ? readBringIn(classId, asked) : null));
  if (!asked) return null;
  const count = asked.ticked.length;
  return (
    <Box wide={860} title={LABELS.addFromClass} onClose={onClose}>
      <p className={css['about']}>
        Into <b>{name}</b>. {LABELS.aboutCopies}
      </p>
      <Classes classes={classes} chosen={asked.from} onChoose={id => setAsked(askedOf(id))} />
      <Tools asked={asked} brought={brought} onAsk={setAsked} />
      <Work
        asked={asked}
        brought={brought}
        from={classes.find(({ id }) => id === asked.from)?.name ?? ''}
        onAsk={setAsked}
      />
      <Foot>
        <p className={css['status']} role="status">
          {brought?.status}{' '}
          {count > 0 && (
            <button
              type="button"
              className={css['link']}
              onClick={() => setAsked({ ...asked, ticked: [], leftOut: 0 })}
            >
              {LABELS.clear}
            </button>
          )}
        </p>
        <button type="button" className={css['no']} onClick={onClose}>
          {LABELS.cancel}
        </button>
        <button type="button" className={css['yes']} disabled={!count} onClick={() => onAdd(asked)}>
          {count ? `${LABELS.add} ${count}` : LABELS.add}
        </button>
      </Foot>
    </Box>
  );
}

/** A radio group: the arrows choose as they move. */
function Classes(props: {
  readonly classes: readonly { readonly id: ClassId; readonly name: string }[];
  readonly chosen: ClassId;
  readonly onChoose: (id: ClassId) => void;
}) {
  return (
    <fieldset className={css['classes']}>
      <legend>{LABELS.from}</legend>
      {props.classes.map(({ id, name }) => (
        <label key={id} data-on={id === props.chosen || undefined}>
          <input type="radio" name="bring-from" checked={id === props.chosen} onChange={() => props.onChoose(id)} />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

interface Asking {
  readonly asked: BringAsked;
  /** Null while the class loads. */
  readonly brought: Brought | null;
  readonly onAsk: (asked: BringAsked) => void;
}

function Tools({ asked, brought, onAsk }: Asking) {
  const { categories = [], modules = [] } = brought ?? {};
  return (
    <div className={css['tools']}>
      <SearchBox
        label={LABELS.searchThere}
        placeholder={LABELS.search}
        clearLabel={LABELS.clearSearch}
        text={asked.search}
        onType={search => onAsk({ ...asked, search })}
      />
      {categories.length > 0 && (
        <Picker
          isSmall
          label={LABELS.category}
          choices={categories}
          chosen={asked.category}
          onChoose={category => onAsk({ ...asked, category })}
        />
      )}
      {modules.length > 0 && (
        <Picker
          isSmall
          label={LABELS.module}
          choices={modules}
          chosen={asked.module}
          onChoose={module => onAsk({ ...asked, module })}
        />
      )}
    </div>
  );
}

const STEPS: Readonly<Record<string, (at: number, count: number) => number>> = {
  ArrowDown: at => at + 1,
  ArrowUp: at => at - 1,
  Home: () => 0,
  End: (_, count) => count - 1,
};

function Work({ asked, brought, onAsk, from }: Asking & { readonly from: string }) {
  const list = useRef<HTMLDivElement>(null);
  const rows = brought?.rows ?? [];
  /** The arrows, Home and End move among the ticks. */
  const move = (event: KeyboardEvent) => {
    const boxes = [...(list.current?.querySelectorAll<HTMLInputElement>('input:not(:disabled)') ?? [])];
    const at = boxes.findIndex(box => box === event.target);
    const next = at < 0 ? undefined : boxes[STEPS[event.key]?.(at, boxes.length) ?? -1];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };
  return (
    <>
      <div className={css['heads']}>
        <label>
          <input
            type="checkbox"
            checked={brought?.all === 'all'}
            ref={box => {
              if (box) box.indeterminate = brought?.all === 'some';
            }}
            disabled={!brought?.all}
            onChange={({ target }) => onAsk(tickAllBrought(asked, rows, target.checked))}
          />
          {LABELS.selectAllThere}
        </label>
        <span>{LABELS.category}</span>
        <span>{LABELS.scoring}</span>
        <span>{LABELS.dateAssigned}</span>
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the keys are the ticks' own */}
      <div ref={list} className={css['rows']} role="group" aria-label={LABELS.toAdd} onKeyDown={move}>
        {rows.map(row => (
          <Row
            key={row.id}
            row={row}
            isOn={asked.ticked.includes(row.id)}
            onTick={(isOn, isRun) => onAsk(tickBrought(asked, rows, row.id, isOn, isRun))}
          />
        ))}
        {!rows.length && <None brought={brought} from={from} onAll={() => onAsk({ ...asked, ...EVERYTHING })} />}
      </div>
    </>
  );
}
const EVERYTHING = { search: '', category: '', module: '' } as const;

function None(props: { readonly brought: Brought | null; readonly from: string; readonly onAll: () => void }) {
  const { brought } = props;
  if (!brought) return <p className={css['none']}>{LABELS.loading}</p>;
  if (brought.isEmpty) return <p className={css['none']}>{props.from} has no assessments yet.</p>;
  return (
    <p className={css['none']}>
      {LABELS.noneMatch}{' '}
      <button type="button" className={css['link']} onClick={props.onAll}>
        {LABELS.showEvery}
      </button>
    </p>
  );
}

function Row(props: {
  readonly row: BringRow;
  readonly isOn: boolean;
  readonly onTick: (isOn: boolean, isRun: boolean) => void;
}) {
  const { row, isOn } = props;
  const chip = { ok: '', here: LABELS.alreadyHere, refused: LABELS.dibelsRefused }[row.stands];
  return (
    <label className={css['row']} data-on={isOn || undefined} data-off={row.stands !== 'ok' || undefined}>
      <input
        type="checkbox"
        checked={isOn}
        disabled={row.stands !== 'ok'}
        onChange={({ target, nativeEvent }) =>
          props.onTick(target.checked, 'shiftKey' in nativeEvent && nativeEvent.shiftKey === true)
        }
      />
      <span className={css['title']}>
        <b>{row.title}</b>
        {row.isDraft && <span className={css['chip']}>{LABELS.draft}</span>}
        {chip && <span className={css['chip']}>{chip}</span>}
        {row.isSameTitle && (
          <span className={css['chip']} data-warn title={LABELS.sameTitleTip}>
            {LABELS.sameTitle}
          </span>
        )}
      </span>
      <span>{row.category}</span>
      <span>{row.scoring}</span>
      <span>{row.day}</span>
    </label>
  );
}
