import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import { readCourseName } from '../../../data-api/commentFacts.ts';
import type { LineKind } from '../../../data-api/classLines.ts';
import type { LineChoice, LineMenu as Lines } from '../model/classLines.ts';
import { addForClass, pickForStudent, tickForClass } from '../model/classLines.ts';
import { LABELS } from '../model/labels.ts';
import css from './LineMenu.module.css';
import { LineEditor } from './LineEditor.tsx';
import { useWriting } from './writing.ts';

const ITEMS = 'button, input[type="checkbox"]';

/** The arrows, Home and End go through the lines and round, and never change the student. */
function step(list: HTMLElement, key: string): void {
  const items = [...list.querySelectorAll<HTMLElement>(ITEMS)];
  const at = items.findIndex(item => item === document.activeElement);
  const last = items.length - 1;
  const next = { Home: 0, End: last, ArrowDown: at === last ? 0 : at + 1, ArrowUp: at <= 0 ? last : at - 1 }[key];
  if (next !== undefined) items[next]?.focus();
}

/** The lines of a kind: which one this student's comment has, and the ones ticked for the class. */
export function LineMenu(props: {
  readonly kind: LineKind;
  readonly name: string;
  readonly tip: string;
  readonly menu: Lines;
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
}) {
  const { kind, name, menu, onOpen } = props;
  const isUsed = menu.choices.some(each => each.isUsed);
  return (
    <DialogTrigger isOpen={props.isOpen} onOpenChange={onOpen}>
      <span title={props.tip}>
        <Button className={css['open'] ?? ''}>{`${isUsed ? '' : '+ '}${name} ▾`}</Button>
      </span>
      <Popover className={css['menu'] ?? ''} placement="bottom end" offset={4} maxHeight={440}>
        <Dialog aria-label={name} className={css['inside'] ?? ''}>
          <Choices kind={kind} name={name} menu={menu} onPicked={() => onOpen(false)} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/** The keys go through the lines, but not from a box to type in. */
function onKey(event: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  if (event.target instanceof HTMLInputElement && event.target.type === 'text') return;
  event.preventDefault();
  event.stopPropagation();
  step(event.currentTarget, event.key);
}

function Choices(props: {
  readonly kind: LineKind;
  readonly name: string;
  readonly menu: Lines;
  readonly onPicked: () => void;
}) {
  const { kind, menu } = props;
  const { desk } = useWriting();
  const course = readCourseName(desk.place.classId);
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the arrows go through its buttons
    <div onKeyDown={onKey}>
      <Ticked kind={kind} menu={menu} onPicked={props.onPicked} />
      <h3 className={css['head']}>{`${kind === 'support' ? 'Lines you will do in' : 'Lines you use in'} ${course}`}</h3>
      {menu.choices.map(({ id, text, isOn }) => (
        <label key={id} className={css['line']}>
          <input type="checkbox" checked={isOn} onChange={() => tickForClass(desk, kind, id, !isOn)} />
          {text}
        </label>
      ))}
      <WriteLine kind={kind} course={course} name={props.name} />
    </div>
  );
}

/** The class's lines, to pick one for this student. */
function Ticked(props: { readonly kind: LineKind; readonly menu: Lines; readonly onPicked: () => void }) {
  const { kind, menu } = props;
  const { desk, studentName } = useWriting();
  const ticked = menu.choices.filter(({ isOn }) => isOn);
  const pick = (id: string) => {
    pickForStudent(desk, kind, id);
    props.onPicked();
  };
  if (!ticked.length) return null;
  return (
    <>
      <h3 className={css['head']}>{`${LABELS.useFor} ${studentName}`}</h3>
      {ticked.map(choice => (
        <Pick key={choice.id} choice={choice} onPick={() => pick(choice.id)} />
      ))}
      <button type="button" className={css['pick']} aria-pressed={menu.isLeftOut} onClick={() => pick('none')}>
        <span className={css['tick']}>{menu.isLeftOut && '✓'}</span>
        <span>
          {LABELS.leaveOut}
          <span className={css['fits']}>{`For ${studentName} only`}</span>
        </span>
      </button>
      <hr className={css['parting']} />
    </>
  );
}

function Pick({ choice, onPick }: { readonly choice: LineChoice; readonly onPick: () => void }) {
  const { text, isUsed, fits } = choice;
  const about = isUsed ? `In use${fits && ` · fits ${fits}`}` : fits && `Fits ${fits}`;
  return (
    <button type="button" className={css['pick']} aria-pressed={isUsed} onClick={onPick}>
      <span className={css['tick']}>{isUsed && '✓'}</span>
      <span>
        {text}
        {about && <span className={css['fits']}>{about}</span>}
      </span>
    </button>
  );
}

function WriteLine(props: { readonly kind: LineKind; readonly course: string; readonly name: string }) {
  const { desk } = useWriting();
  const [isOpen, setIsOpen] = useState(false);
  if (!isOpen) {
    return (
      <button type="button" className={css['write']} onClick={() => setIsOpen(true)}>
        {LABELS.writeOwn}
      </button>
    );
  }
  return (
    <LineEditor
      label={`${props.name} for ${props.course}`}
      text=""
      onSave={text => addForClass(desk, props.kind, text)}
      onClose={() => setIsOpen(false)}
    />
  );
}
