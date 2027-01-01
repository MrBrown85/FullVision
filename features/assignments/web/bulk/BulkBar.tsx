import { useState } from 'react';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import type { BulkField } from '../../model/bulkAct.ts';
import { bulkAssigned, MOVES } from '../../model/bulkAct.ts';
import { LABELS } from '../../model/labels.ts';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { usePage } from '../pageContext.ts';
import { DayBox } from './cells.tsx';
import css from './BulkEdit.module.css';
import type { Bulk } from './useBulk.ts';

const FACTORS = [0.5, 1, 1.5, 2, 3];
export const SENDS = [
  { id: 'nothing', name: 'Nothing' },
  { id: 'photos', name: 'Photos' },
  { id: 'photos_files', name: 'Photos and Files' },
] as const;

/** Over the ticked rows: what they can all be set to at once. */
export function BulkBar({ page }: { readonly page: Bulk }) {
  const { classId, tell, undoLast } = usePage();
  const { list, bulk, setBulk, changeTicked } = page;
  const set = (field: BulkField, choices: readonly { readonly id: string; readonly name: string }[]) =>
    choices.map(({ id, name }) => ({ name, onChoose: () => changeTicked(field, id) }));
  const { categories, modules, tickedDrafts } = list;
  return (
    <div className={css['bar']} role="group" aria-label="Change the ticked assessments">
      <b>{list.ticked.length} Selected</b>
      {tickedDrafts.length > 0 && (
        <button type="button" className={css['main']} onClick={() => tell(bulkAssigned(classId, tickedDrafts))}>
          {LABELS.assign}
        </button>
      )}
      {categories.length > 0 && <Set name={LABELS.setCategory} actions={set('category', categories)} />}
      {modules.length > 0 && (
        <Set name={LABELS.setModule} actions={set('module', [{ id: '', name: LABELS.noModule }, ...modules])} />
      )}
      <LateAndDates page={page} />
      <Set
        name={LABELS.setFactor}
        actions={set(
          'factor',
          FACTORS.map(factor => ({ id: String(factor), name: `× ${factor}` })),
        )}
      />
      {list.takesWork && <Set name={LABELS.studentsSend} actions={set('sends', SENDS)} />}
      <span className={css['ends']}>
        {undoLast && (
          <button type="button" className={css['link']} onClick={undoLast}>
            {SHARED.undo}
          </button>
        )}
        <button type="button" className={css['link']} onClick={() => setBulk({ ...bulk, ticked: [], last: null })}>
          {LABELS.clear}
        </button>
      </span>
    </div>
  );
}

const Set = (props: { readonly name: string; readonly actions: Parameters<typeof ActionMenu>[0]['actions'] }) => (
  <ActionMenu label={props.name} actions={props.actions}>
    {props.name}
  </ActionMenu>
);

const LATE = [
  { id: 'keep', name: 'Yes, Marked Late' },
  { id: 'term', name: 'Until End of Term' },
  { id: 'until', name: 'Until a Day…' },
  { id: 'stop', name: 'No' },
] as const;

/** Late Work… and Dates…. A day to give opens a box in the bar, which saves when it is left. */
function LateAndDates({ page }: { readonly page: Bulk }) {
  const { list, changeTicked } = page;
  const [giving, setGiving] = useState<'due' | 'until' | null>(null);
  const applies = list.rows.filter(({ id, late }) => list.ticked.includes(id) && late?.late);
  const isTerm = applies.some(({ late }) => late?.choices.some(({ id }) => id === 'term'));
  const choices = LATE.filter(({ id }) => id !== 'term' || isTerm);
  // No row's last day falls before its own due date.
  const first =
    applies
      .map(({ due }) => due)
      .sort()
      .at(-1) ?? '';
  return (
    <>
      {applies.length > 0 && (
        <Set
          name={LABELS.lateMenu}
          actions={choices.map(({ id, name }) => ({
            name,
            onChoose: () => (id === 'until' ? setGiving('until') : changeTicked('late', id)),
          }))}
        />
      )}
      <Set
        name={LABELS.datesMenu}
        actions={[
          { name: LABELS.setDue, icon: 'calendar', onChoose: () => setGiving('due') },
          ...MOVES.map(({ days, name }) => ({
            name,
            icon: days > 0 ? ('dateLater' as const) : ('dateEarlier' as const),
            onChoose: () => changeTicked('move', String(days)),
          })),
        ]}
      />
      {giving && (
        <Giving
          what={giving}
          first={first}
          onLeave={day => {
            setGiving(null);
            if (day) changeTicked(giving, day);
          }}
        />
      )}
    </>
  );
}

/** The day a due date or Late Work is given. */
function Giving(props: {
  readonly what: 'due' | 'until';
  /** The earliest it can be. */
  readonly first: string;
  readonly onLeave: (day: string) => void;
}) {
  const name = props.what === 'due' ? LABELS.setDue : LABELS.lateUntil;
  const min = props.what === 'until' ? props.first : '';
  return (
    <label className={css['giving']}>
      {name}
      <DayBox id={props.what} label={name} day="" min={min} isFirst onLeave={props.onLeave} />
    </label>
  );
}
