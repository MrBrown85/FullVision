import type { RowId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { isRepeatPress } from '../../../ui/isRepeatPress.ts';
import { plusMinusPicked } from '../model/act.ts';
import type { GraderCard } from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import type { MemberLine, RowOwn } from '../model/members.ts';
import css from './MemberLines.module.css';
import type { Grading } from './useGrader.ts';

interface Props {
  readonly grading: Grading;
  /** The page's own: each line's is this with its student. */
  readonly cell: Cell;
  readonly rowId: RowId;
  readonly own: RowOwn;
}

/** A table for the students graded on a row on their own: the levels named once, then a line for each. */
export function MemberLines(props: Props) {
  const { linesName, lines } = props.own;
  const [first] = lines;
  if (!first) return null;
  return (
    <div role="table" aria-label={linesName} className={css['table']} data-count={first.card.levels.length}>
      <div role="row" className={css['line']}>
        <span />
        {first.card.levels.map(({ key, name, number }) => (
          <span key={key} role="columnheader" title={name} className={css['head']}>
            {number || name}
            {number && <small>{name}</small>}
          </span>
        ))}
        <span />
      </div>
      {lines.map(line => (
        <Line key={line.studentId} {...props} line={line} />
      ))}
    </div>
  );
}

function Line({ grading, cell, rowId, line }: Props & { readonly line: MemberLine }) {
  const { studentId, name, spoken, isShown, back } = line;
  return (
    <div role="row" className={css['line']} data-member={studentId} data-locked={line.isLocked || undefined}>
      <button
        type="button"
        className={css['who']}
        data-stop
        aria-pressed={isShown}
        aria-label={spoken}
        title={name}
        onClick={() => grading.showWork(studentId)}
      >
        {name}
      </button>
      <Levels {...{ grading, rowId, line }} cell={{ ...cell, studentId }} />
      <span className={css['more']}>
        {back && (
          <ActionMenu
            label={`${LABELS.more}: ${name}`}
            actions={[{ name: back, icon: <Icon name="undo" />, onChoose: () => grading.backOnRow(studentId, rowId) }]}
          >
            <Icon name="more" />
          </ActionMenu>
        )}
      </span>
    </div>
  );
}

function Levels({
  grading,
  cell,
  rowId,
  line,
}: Pick<Props, 'grading' | 'cell' | 'rowId'> & { readonly line: MemberLine }) {
  const { name, isLocked, card } = line;
  const { tell } = grading;
  return card.levels.map(({ key, name: level, level: colour, isChosen, spoken }) => (
    <span key={key} role="cell" className={css['cell']} data-level={isChosen ? colour : undefined} data-one-press>
      <button
        type="button"
        className={css['pick']}
        aria-label={`${name}, ${isChosen ? spoken : level}`}
        aria-pressed={isChosen}
        aria-disabled={isLocked}
        onClick={event => !isRepeatPress(event) && grading.pickLevel(cell, card, key)}
      />
      {isChosen && <Signs signs={card.signs} onSign={sign => tell(plusMinusPicked(cell, rowId, sign))} />}
    </span>
  ));
}

const Signs = (props: { readonly signs: GraderCard['signs']; readonly onSign: (sign: -1 | 1) => void }) => {
  const { signs, onSign } = props;
  if (!signs) return <Icon name="check" />;
  const each = [
    { ...signs.minus, sign: -1, words: LABELS.lower },
    { ...signs.plus, sign: 1, words: LABELS.higher },
  ] as const;
  return each.map(({ label, isOn, isOff, sign, words }) => (
    <button
      key={sign}
      type="button"
      className={css['sign']}
      aria-label={label}
      aria-pressed={isOn}
      aria-disabled={isOff}
      onClick={event => !isRepeatPress(event) && onSign(sign)}
    >
      {words}
    </button>
  ));
};
