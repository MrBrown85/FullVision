import type { Ref } from 'react';
import { INKS } from '../../../../data-api/pageMarks.ts';
import { LABELS } from '../../model/labels.ts';
import type { MarkUpShown } from '../../model/markUp.ts';
import { COLOURS, TOOLS } from '../../model/markUp.ts';
import { Drawn } from '../Drawn.tsx';
import css from './MarkTray.module.css';
import type { Marking } from './useMarking.ts';
import { toEnds } from './WorkBar.tsx';

/** Mark Up's tools, under the work's own tool bar: what is in hand, its colour, Undo and Redo, and who sees the marks. */
export function MarkTray(props: {
  readonly ref: Ref<HTMLDivElement>;
  readonly marking: Marking;
  readonly shown: MarkUpShown;
}) {
  const { ref, marking, shown } = props;
  const { canStep, said } = marking;
  return (
    <div ref={ref} role="toolbar" tabIndex={-1} aria-label={LABELS.markUp} className={css['tray']} onKeyDown={toEnds}>
      <ToolPicks marking={marking} />
      <Inks marking={marking} />
      {(['undo', 'redo'] as const).map(does => (
        <button
          key={does}
          type="button"
          className={css['step']}
          aria-label={LABELS[does]}
          title={LABELS[does]}
          // Grey, not disabled: that would lose the keyboard.
          aria-disabled={!canStep[does]}
          onClick={() => marking.step(does)}
        >
          <Drawn name={does} size={16} />
        </button>
      ))}
      <span className={css['sees']} title={shown.tip}>
        {shown.chip}
      </span>
      <span role="status" className={css['said']}>
        {said}
      </span>
    </div>
  );
}

const ToolPicks = ({ marking }: { readonly marking: Marking }) => (
  <div role="group" aria-label={LABELS.markTool} className={css['track']}>
    {TOOLS.map(({ tool, name }) => (
      <button
        key={tool}
        type="button"
        className={css['tool']}
        aria-label={name}
        title={name}
        aria-pressed={marking.tools.tool === tool}
        data-mark-tool={tool}
        onClick={() => marking.pick(tool)}
      >
        <Drawn name={tool} />
        <span>{name}</span>
      </button>
    ))}
  </div>
);

const Inks = ({ marking: { tools } }: { readonly marking: Marking }) => (
  <div role="group" aria-label={LABELS.colour} className={css['inks']}>
    {COLOURS.map(({ ink, name }) => (
      <button
        key={ink}
        type="button"
        className={css['ink']}
        style={{ '--ink': INKS[ink] }}
        aria-label={name}
        title={name}
        aria-pressed={tools.ink === ink}
        onClick={() => tools.pickInk(ink)}
      />
    ))}
  </div>
);
