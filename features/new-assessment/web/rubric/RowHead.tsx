import { useId } from 'react';
import { levelsOf } from '../../../../data-api/rubricLevels.ts';
import type { RubricRow } from '../../../../data-api/wholeRubric.ts';
import { useQuestion } from '../../../../ui/useQuestion.tsx';
import { LABELS } from '../../model/labels.ts';
import {
  pointsAt,
  removeQuestion,
  weightFrom,
  withDuplicate,
  withMoved,
  withoutRow,
  withPoints,
} from '../../model/rubricEdit.ts';
import css from './Editor.module.css';
import { useEditing } from './editing.ts';
import grid from './Grid.module.css';
import { NumberBox } from './NumberBox.tsx';
import { Over } from './Over.tsx';
import { RubricTags } from './RubricTags.tsx';

const isDefaultName = (name: string): boolean => /^Criterion \d+$/.test(name);

/** A row's name, its competencies, Grade Individually, and its settings behind ··· */
export function RowHead({ row, at }: { readonly row: RubricRow; readonly at: number }) {
  const { classId, changeRow, open, setOpen, comments, setComments, each } = useEditing();
  const isOpen = open?.what === 'row' && open.id === row.id;
  return (
    <th scope="row" className={css['rowHead']}>
      <textarea
        data-row-name
        rows={1}
        className={`${grid['name']} ${css['rowName']}`}
        aria-label={LABELS.criterionName}
        placeholder={LABELS.nameCriterion}
        value={row.name}
        // The first key typed replaces a name nobody chose.
        onFocus={event => isDefaultName(row.name) && event.target.select()}
        onChange={event => changeRow(row.id, now => ({ ...now, name: event.target.value.replaceAll('\n', ' ') }))}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return;
          event.preventDefault();
          event.currentTarget.closest('tr')?.querySelector<HTMLElement>('td textarea')?.focus();
        }}
      />
      {each(row)}
      <span className={css['tools']}>
        <RubricTags classId={classId} rowId={row.id} tagIds={row.tagIds} />
        <span className={css['anchor']}>
          <button
            type="button"
            className={css['link']}
            aria-label={LABELS.weightAndPoints}
            aria-expanded={isOpen}
            onClick={() => setOpen(isOpen ? null : { what: 'row', id: row.id })}
          >
            ···
          </button>
          {isOpen && <RowMenu row={row} at={at} />}
        </span>
        {comments !== row.id && (
          <button type="button" className={css['link']} onClick={() => setComments(row.id)}>
            {LABELS.addComments}
          </button>
        )}
      </span>
    </th>
  );
}

function RowMenu({ row, at }: { readonly row: RubricRow; readonly at: number }) {
  const { rubric, change, changeRow, setOpen, scored } = useEditing();
  const { box, ask } = useQuestion();
  const weight = useId();
  const hasPoints = rubric.style !== 'single_point' && !rubric.levels;
  const count = scored[row.id] ?? 0;
  const remove = async () => {
    if (count && !(await ask({ ...removeQuestion(row, count), isDanger: true }))) return;
    change(now => withoutRow(now, row.id));
    setOpen(null);
  };
  const act = (words: string, go: Parameters<typeof change>[0], isOff = false) => (
    <button type="button" disabled={isOff} onClick={() => change(go)}>
      {words}
    </button>
  );
  return (
    <Over label={LABELS.weightAndPoints}>
      <label htmlFor={weight}>
        {LABELS.weight}
        <NumberBox
          id={weight}
          value={row.weight}
          onType={text => changeRow(row.id, now => ({ ...now, weight: weightFrom(text) }))}
        />
      </label>
      {hasPoints && <Points row={row} />}
      {act(LABELS.duplicate, now => withDuplicate(now, row.id))}
      {act(LABELS.moveUp, now => withMoved(now, row.id, -1), at === 0)}
      {act(LABELS.moveDown, now => withMoved(now, row.id, 1), at === rubric.rows.length - 1)}
      <button
        type="button"
        data-danger
        disabled={rubric.rows.length === 1}
        onClick={() => void remove().catch(reportError)}
      >
        {LABELS.removeCriterion}
      </button>
      {box}
    </Over>
  );
}

/** What each of the four levels is worth. */
function Points({ row }: { readonly row: RubricRow }) {
  const { classId, rubric, changeRow } = useEditing();
  const id = useId();
  return (
    <>
      <b>{LABELS.pointsEach}</b>
      {levelsOf(classId, rubric).map(({ k, name }) => (
        <label key={k} htmlFor={`${id}-${k}`}>
          {name}
          <NumberBox
            id={`${id}-${k}`}
            value={pointsAt(row, k)}
            onType={text => changeRow(row.id, now => withPoints(now, k, text))}
          />
        </label>
      ))}
    </>
  );
}
