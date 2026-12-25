import type { FormEvent, KeyboardEvent, RefObject } from 'react';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { addWorkLink } from '../../../../data-api/handIn.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { LABELS } from '../../model/labels.ts';
import css from './AttachWork.module.css';
import { toWorkIcon } from './toWorkIcon.ts';

interface Props {
  readonly cell: Cell;
  readonly called: string;
  readonly opener: RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
}

/** What is typed, and adding it. The form goes with the + once a link is in. */
function useLink({ cell, opener, onClose }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const [isBusy, setBusy] = useState(false);
  const pressed = useEffectEvent(({ target }: PointerEvent) => {
    if (target instanceof Node && !form.current?.contains(target)) onClose();
  });
  useEffect(() => {
    form.current?.querySelector('input')?.focus({ preventScroll: true });
    const heard = (event: PointerEvent) => pressed(event);
    document.addEventListener('pointerdown', heard);
    return () => document.removeEventListener('pointerdown', heard);
  }, []);
  const add = async () => {
    setBusy(true);
    const why = await addWorkLink(cell, address, name);
    setBusy(false);
    setProblem(why);
    if (why) form.current?.querySelector('input')?.focus();
    else toWorkIcon(cell);
  };
  return {
    form,
    address,
    setAddress,
    name,
    setName,
    problem,
    submit: (event: FormEvent) => {
      event.preventDefault();
      if (!isBusy) add().catch(reportError);
    },
    back: () => {
      onClose();
      opener.current?.focus({ preventScroll: true });
    },
  };
}

/** A web address and an optional name. Escape, Cancel and a press anywhere else close it. */
export function LinkForm(props: Props) {
  const said = useId();
  const link = useLink(props);
  // What is typed here is no key of the row's or the page's.
  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') link.back();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape, from any box inside it
    <form
      ref={link.form}
      className={css['form']}
      aria-label={`Attach a Link for ${props.called}`}
      noValidate
      onSubmit={link.submit}
      onKeyDown={onKeyDown}
    >
      <input
        type="url"
        autoComplete="off"
        spellCheck={false}
        className={css['box']}
        aria-label={LABELS.webAddress}
        aria-invalid={link.problem !== ''}
        aria-describedby={said}
        placeholder={LABELS.pasteAddress}
        value={link.address}
        onChange={({ target }) => link.setAddress(target.value)}
      />
      <input
        type="text"
        autoComplete="off"
        maxLength={200}
        className={css['box']}
        aria-label={LABELS.linkName}
        placeholder={LABELS.linkName}
        value={link.name}
        onChange={({ target }) => link.setName(target.value)}
      />
      <p id={said} role="status" className={css['problem']}>
        {link.problem}
      </p>
      <Answers onCancel={link.back} />
    </form>
  );
}

const Answers = ({ onCancel }: { readonly onCancel: () => void }) => (
  <span className={css['answers']}>
    <button type="button" className={css['cancel']} onClick={onCancel}>
      {SHARED.cancel}
    </button>
    <button type="submit" className={css['add']}>
      {LABELS.addLink}
    </button>
  </span>
);
