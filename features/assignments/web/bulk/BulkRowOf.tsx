import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { AssessmentId, CategoryId, ModuleId } from '../../../../data-api/ids.ts';
import { moveRow } from '../../../../data-api/workOrder.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { Picker } from '../../../../ui/Picker.tsx';
import type { BulkRow } from '../../model/bulk.ts';
import { pressTick } from '../../model/bulk.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import type { Moving } from '../useMoving.ts';
import { SENDS } from './BulkBar.tsx';
import css from './BulkEdit.module.css';
import { DayBox, FactorBox, TitleBox } from './cells.tsx';
import type { Bulk } from './useBulk.ts';

interface Props {
  readonly page: Bulk;
  readonly row: BulkRow;
}

export function BulkRowOf(
  props: Props & {
    readonly moving: Moving;
    readonly beside: { readonly above: AssessmentId | null; readonly below: AssessmentId | null };
  },
) {
  const { page, row, moving } = props;
  const { ways } = usePage();
  const { list, bulk, changeRow, refused } = page;
  const isTicked = list.ticked.includes(row.id);
  const name = row.title || 'Untitled';
  const landing = moving.landing?.on === row.id ? moving.landing.how : undefined;
  return (
    <tr
      data-work={row.id}
      data-landing={landing}
      data-moved={moving.moved?.id === row.id || undefined}
      data-ticked={isTicked || undefined}
    >
      <td>{!bulk.sort && <Handle {...props} name={name} />}</td>
      <TickCell page={page} row={row} isTicked={isTicked} name={name} />
      <td className={css['titleCell']}>
        <span className={css['titled']}>
          {row.isDraft && <span className={css['draft']}>{LABELS.draft}</span>}
          <TitleBox
            id={`title|${row.key}|${refused}`}
            title={row.title}
            onLeave={title => changeRow(row, 'title', title)}
          />
        </span>
      </td>
      <Sorted {...props} />
      <DatesAndFactor page={page} row={row} />
      <td className={css['scoring']}>{row.scoringWords}</td>
      {list.takesWork && <Work page={page} row={row} />}
      <td>
        <a className={css['link']} href={ways.editPage(row.id)}>
          {LABELS.open}
        </a>
      </td>
    </tr>
  );
}

/** A list as wide as its column. */
const Pick = <Id extends string>(props: Omit<Parameters<typeof Picker<Id>>[0], 'isSmall'>) => (
  <span className={css['pick']}>
    <Picker isSmall {...props} />
  </span>
);

/** With Shift it ticks every row from the last one ticked. */
function TickCell({ page, row, isTicked, name }: Props & { readonly isTicked: boolean; readonly name: string }) {
  const { list, bulk, setBulk } = page;
  return (
    <td>
      <input
        type="checkbox"
        aria-label={`Select ${name}`}
        checked={isTicked}
        onChange={({ target, nativeEvent }) => {
          const isRun = 'shiftKey' in nativeEvent && nativeEvent.shiftKey === true;
          setBulk(pressTick(bulk, list.rows, row.id, target.checked, isRun));
        }}
      />
    </td>
  );
}

function DatesAndFactor({ page, row }: Props) {
  const { changeRow, refused } = page;
  const idOf = (field: string) => `${field}|${row.key}|${refused}`;
  return (
    <>
      <td>
        <DayBox
          id={idOf('assigned')}
          label={LABELS.dateAssigned}
          day={row.assigned}
          onLeave={day => day && changeRow(row, 'assigned', day)}
        />
        {row.seen && <span className={css['under']}>{row.seen}</span>}
      </td>
      <td>
        <DayBox id={idOf('due')} label={LABELS.dueDate} day={row.due} onLeave={day => changeRow(row, 'due', day)} />
        {row.isEarly && <span className={css['warn']}>{LABELS.early}</span>}
      </td>
      <td>
        {row.scoring !== 'dibels' && (
          <FactorBox id={idOf('factor')} factor={row.share.factor} onLeave={to => changeRow(row, 'factor', to)} />
        )}
        {row.share.words && <span className={css['under']}>{row.share.words}</span>}
      </td>
    </>
  );
}

/** It is dragged by this, or moved a place by Up and Down on it. */
function Handle(props: Parameters<typeof BulkRowOf>[0] & { readonly name: string }) {
  const { row, moving, beside } = props;
  const { classId } = usePage();
  const move = (event: KeyboardEvent) => {
    const to = event.key === 'ArrowUp' ? beside.above : event.key === 'ArrowDown' ? beside.below : null;
    if (!to) return;
    event.preventDefault();
    moveRow(classId, row.id, to, event.key === 'ArrowDown');
  };
  return (
    <button
      type="button"
      className={css['grip']}
      aria-label={`Move ${props.name} (Up or Down arrow)`}
      onKeyDown={move}
      {...moving.gripOf({ what: 'row', id: row.id })}
    >
      ⠿
    </button>
  );
}

/** Its module and category, in a class that has them. */
function Sorted({ page, row }: Props) {
  const { list, changeRow } = page;
  const { modules, categories } = list;
  const own = categories.find(({ id }) => id === row.categoryId);
  const none = { id: '', name: row.needsCategory ? LABELS.choose : LABELS.noCategory } as const;
  return (
    <>
      {modules.length > 0 && (
        <td>
          <Pick<ModuleId | ''>
            label={LABELS.module}
            choices={[{ id: '', name: LABELS.noModule } as const, ...modules]}
            chosen={modules.find(({ id }) => id === row.moduleId)?.id ?? ''}
            onChoose={to => changeRow(row, 'module', to)}
          />
        </td>
      )}
      {categories.length > 0 && (
        <td>
          <span className={css['category']}>
            <span className={css['dot']} style={{ background: own?.pill.words }} />
            <Pick<CategoryId | ''>
              label={LABELS.category}
              choices={own ? categories : [none, ...categories]}
              chosen={own?.id ?? ''}
              onChoose={to => to && changeRow(row, 'category', to)}
            />
          </span>
        </td>
      )}
    </>
  );
}

/** What students send for it, and until when. */
function Work({ page, row }: Props) {
  const { changeRow, refused } = page;
  const [isGiving, setGiving] = useState(false);
  const { late } = row;
  return (
    <>
      <td>
        <Pick
          label={LABELS.studentsSend}
          choices={SENDS}
          chosen={row.sends}
          onChoose={to => changeRow(row, 'sends', to)}
        />
      </td>
      <td>
        {isGiving && (
          <DayBox
            id={`until|${row.key}|${refused}`}
            label={LABELS.lastDay}
            day=""
            min={row.due}
            isFirst
            onLeave={day => {
              setGiving(false);
              if (day) changeRow(row, 'until', day);
            }}
          />
        )}
        {!isGiving && late?.late && (
          <ActionMenu
            label={`Late work: ${late.fullWords}`}
            actions={late.choices.map(({ id, name }) => ({
              name,
              onChoose: () => (id === 'until' ? setGiving(true) : changeRow(row, 'late', id)),
            }))}
          >
            {late.words} ▾
          </ActionMenu>
        )}
        {late?.isClosed && <span className={css['warn']}>{LABELS.closed}</span>}
      </td>
    </>
  );
}
