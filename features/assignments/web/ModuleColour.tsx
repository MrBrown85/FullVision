import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ModuleId } from '../../../data-api/ids.ts';
import { colourModule, hexColour, readModuleColours } from '../../../data-api/workOrder.ts';
import { LABELS } from '../model/labels.ts';
import css from './Assignments.module.css';
import { usePage } from './pageContext.ts';

/** A module's colour opens a small set to choose from, and under it any other. */
export function ModuleColour({ id, colour }: { readonly id: ModuleId; readonly colour: string }) {
  const { classId } = usePage();
  const [isOpen, setOpen] = useState(false);
  const choose = (to: string) => {
    colourModule(classId, id, to);
    setOpen(false);
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape and leaving, from what is inside it
    <span
      className={css['colours']}
      onBlur={({ relatedTarget, currentTarget }) => !currentTarget.contains(relatedTarget) && setOpen(false)}
      onKeyDown={({ key }) => key === 'Escape' && setOpen(false)}
    >
      <button
        type="button"
        className={css['colour']}
        style={{ background: colour }}
        aria-label={LABELS.changeColour}
        title={LABELS.changeColour}
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
      />
      {isOpen && (
        <span className={css['swatches']} role="group" aria-label={LABELS.changeColour}>
          {readModuleColours().map((each, at) => (
            <button
              key={each}
              type="button"
              style={{ background: each }}
              aria-label={`Colour ${at + 1}`}
              aria-pressed={each === colour}
              onClick={() => choose(each)}
            />
          ))}
          <Custom colour={hexColour(colour) ?? readModuleColours()[0] ?? ''} onChoose={choose} />
        </span>
      )}
    </span>
  );
}

/** The computer's own colour picker, and a box to type a colour in. It is saved as the picker closes, or with Enter. */
function Custom(props: { readonly colour: string; readonly onChoose: (colour: string) => void }) {
  const [typed, setTyped] = useState(props.colour);
  const well = useRef<HTMLInputElement>(null);
  const valid = hexColour(typed);
  // React's own change is each move in the picker. The browser's is the picker closing.
  const picked = useEffectEvent(() => well.current && props.onChoose(well.current.value));
  useEffect(() => {
    const box = well.current;
    const heard = () => picked();
    box?.addEventListener('change', heard);
    return () => box?.removeEventListener('change', heard);
  }, []);
  return (
    <span className={css['custom']}>
      <span>{LABELS.customColour}</span>
      <input
        ref={well}
        type="color"
        className={css['customBox']}
        aria-label={LABELS.pickColour}
        value={valid ?? props.colour}
        onChange={({ target }) => setTyped(target.value)}
      />
      <input
        type="text"
        className={css['customBox']}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        aria-label={LABELS.hexColour}
        aria-invalid={!valid}
        value={typed}
        onChange={({ target }) => setTyped(target.value)}
        onKeyDown={({ key }) => key === 'Enter' && valid && props.onChoose(valid)}
      />
    </span>
  );
}
