import type { CSSProperties } from 'react';
import { readMapColours } from '../../../data-api/classMap.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';

declare module 'react' {
  interface CSSProperties {
    '--its-colour'?: string;
  }
}

export const colourOf = (colour: string): CSSProperties => ({ '--its-colour': colour });

/** The colours a competency, a folder or a subject can have, and any other. */
export const Swatches = (props: {
  readonly label: string;
  readonly chosen: string;
  readonly onChoose: (colour: string) => void;
}) => (
  <div className={css['swatches']} role="group" aria-label={props.label}>
    {readMapColours().map((colour, at) => (
      <button
        key={colour}
        type="button"
        className={css['swatch']}
        style={colourOf(colour)}
        aria-label={`${props.label} ${at + 1}`}
        aria-pressed={colour === props.chosen.toLowerCase()}
        onClick={() => props.onChoose(colour)}
      />
    ))}
    <input
      type="color"
      aria-label={LABELS.otherColour}
      value={/^#[0-9a-f]{6}$/i.test(props.chosen) ? props.chosen : readMapColours()[0]}
      onChange={event => props.onChoose(event.target.value)}
    />
  </div>
);
