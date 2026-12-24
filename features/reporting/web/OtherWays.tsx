import { takeWay } from '../model/act.ts';
import { LABELS } from '../model/labels.ts';
import type { Line } from '../model/lines.ts';
import { otherWays } from '../model/say.ts';
import { Chip } from './Chip.tsx';
import css from './SentenceLine.module.css';
import { useWriting } from './writing.ts';

/** More of the bank's sentences for the same fact, each with how many classmates have it. */
export function OtherWays({ line, onClose }: { readonly line: Line; readonly onClose: () => void }) {
  const { desk, sheet } = useWriting();
  const row = desk.rows[line.at];
  const ways = row ? otherWays(desk, row, line.box, sheet.uses) : [];
  return (
    <ul className={css['ways']} aria-label={LABELS.otherWaysLabel}>
      {ways.map(way => (
        <li key={way.row.id} className={css['way']}>
          <span className={css['wayText']}>{way.row.text}</span>
          {way.uses > 0 && (
            <Chip title={`Used for ${way.uses} other ${way.uses === 1 ? 'student' : 'students'} in this class`}>
              {way.uses}
            </Chip>
          )}
          <button
            type="button"
            className={css['button']}
            onClick={() => {
              takeWay(desk, line.at, way.row);
              onClose();
            }}
          >
            {LABELS.useIt}
          </button>
        </li>
      ))}
      {!ways.length && <li className={css['way']}>{LABELS.noOtherWay}</li>}
    </ul>
  );
}
