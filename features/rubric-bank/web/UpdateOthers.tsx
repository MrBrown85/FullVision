import { useState } from 'react';
import type { ClassId, RowId } from '../../../data-api/ids.ts';
import type { LinkedRubricChange } from '../../../data-api/linkedRubrics.ts';
import { Answers, Box } from '../../../ui/Box.tsx';
import { LABELS, listed } from '../model/labels.ts';
import type { ChosenChange } from '../model/saving.ts';
import { linkedNotes, removalWords } from '../model/saving.ts';
import css from './RubricBank.module.css';

/** The same change offered to each class with a copy, ticked. A row students are scored on there has a tick of its own,
    empty to start. */
export function UpdateOthers(props: {
  readonly changes: readonly LinkedRubricChange[];
  readonly onAnswer: (chosen: readonly ChosenChange[]) => void;
}) {
  const { changes, onAnswer } = props;
  const [left, setLeft] = useState<readonly ClassId[]>([]);
  const [removed, setRemoved] = useState<readonly RowId[]>([]);
  const answer = (isYes: boolean) =>
    onAnswer(
      isYes ? changes.filter(({ copy }) => !left.includes(copy.classId)).map(change => ({ change, removed })) : [],
    );
  return (
    <Box wide={520} title={LABELS.updateTitle} onClose={() => onAnswer([])}>
      <p className={css['about']}>
        This rubric is also in {listed(changes.map(({ copy }) => copy.className))}. Make the same change there?
      </p>
      {changes.map(change => {
        const { classId } = change.copy;
        return (
          <There
            key={classId}
            change={change}
            isOn={!left.includes(classId)}
            onTick={() => setLeft(toggled(left, classId))}
            removed={removed}
            onRemove={rowId => setRemoved(toggled(removed, rowId))}
          />
        );
      })}
      <Answers yes={LABELS.update} no={LABELS.onlyThis} onAnswer={answer} />
    </Box>
  );
}

function There(props: {
  readonly change: LinkedRubricChange;
  readonly isOn: boolean;
  readonly onTick: () => void;
  readonly removed: readonly RowId[];
  readonly onRemove: (rowId: RowId) => void;
}) {
  const { change, removed } = props;
  return (
    <section className={css['there']}>
      <label>
        <input type="checkbox" checked={props.isOn} onChange={props.onTick} />
        <b>{change.copy.className}</b>
      </label>
      <ul>
        {change.says.map(line => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {change.removals.map(({ rowId, name, students }) => (
        <label key={rowId}>
          <input type="checkbox" checked={removed.includes(rowId)} onChange={() => props.onRemove(rowId)} />
          {removalWords(name, students)}
        </label>
      ))}
      {linkedNotes(change).map(note => (
        <p key={note} className={css['about']}>
          {note}
        </p>
      ))}
    </section>
  );
}

const toggled = <T,>(list: readonly T[], one: T): readonly T[] =>
  list.includes(one) ? list.filter(each => each !== one) : [...list, one];
