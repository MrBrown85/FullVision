import type { ReactNode } from 'react';
import { saveWorkOrder } from '../../../../data-api/workOrder.ts';
import type { BulkSort } from '../../model/bulk.ts';
import { NOTHING_BULK, orderSorted, pressSort, pressTickAll } from '../../model/bulk.ts';
import { reopened } from '../../model/bulkAct.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import { useMoving } from '../useMoving.ts';
import { BulkBar } from './BulkBar.tsx';
import css from './BulkEdit.module.css';
import { BulkFilters } from './BulkFilters.tsx';
import { BulkRowOf } from './BulkRowOf.tsx';
import type { Bulk } from './useBulk.ts';
import { useBulk } from './useBulk.ts';
import { useGlide } from './useGlide.ts';

/** Every assessment as a row, its boxes changed in place. */
export function BulkEdit() {
  const { classId } = usePage();
  const page = useBulk();
  const { list, bulk, setBulk } = page;
  const moving = useMoving({ classId, modules: [], onMade: () => undefined });
  const body = useGlide(list.rows.map(({ key }) => key).join());
  return (
    <div className={css['page']}>
      <BulkFilters page={page} />
      <div className={css['table']}>
        {list.ticked.length > 0 && <BulkBar page={page} />}
        {bulk.sort && <SortBar page={page} sort={bulk.sort} />}
        {bulk.isClosed && <Reopen page={page} />}
        <table>
          <Heads page={page} />
          <tbody ref={body}>
            {list.rows.map((row, at) => (
              <BulkRowOf
                key={row.key}
                page={page}
                row={row}
                moving={moving}
                beside={{ above: list.rows[at - 1]?.id ?? null, below: list.rows[at + 1]?.id ?? null }}
              />
            ))}
          </tbody>
        </table>
        {!list.rows.length && (
          <p className={css['none']}>
            {list.total ? LABELS.noRows : LABELS.noWork}{' '}
            {list.total > 0 && (
              <button
                type="button"
                className={css['link']}
                onClick={() => setBulk({ ...NOTHING_BULK, sort: bulk.sort, isDown: bulk.isDown, ticked: bulk.ticked })}
              >
                {LABELS.clearList}
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

const SORTS = {
  title: LABELS.title,
  module: LABELS.module,
  category: LABELS.category,
  assigned: LABELS.dateAssigned,
  due: LABELS.dueDate,
  factor: LABELS.factor,
} as const;

/** "Sorted by Due Date." A sort changes nothing until it is kept. */
function SortBar({ page, sort }: { readonly page: Bulk; readonly sort: BulkSort }) {
  const { classId } = usePage();
  const { bulk, setBulk } = page;
  const unsort = () => setBulk({ ...bulk, sort: null, isDown: false });
  return (
    <div className={css['bar']} role="status">
      <span>Sorted by {SORTS[sort]}. The class’s order is unchanged.</span>
      <span className={css['ends']}>
        <button
          type="button"
          className={css['outline']}
          onClick={() => {
            saveWorkOrder(classId, orderSorted(classId, bulk));
            unsort();
          }}
        >
          {LABELS.keepOrder}
        </button>
        <button type="button" className={css['link']} onClick={unsort}>
          {LABELS.myOrder}
        </button>
      </span>
    </div>
  );
}

/** Over the closed ones, while only they are listed. */
function Reopen({ page: { list } }: { readonly page: Bulk }) {
  const { classId, tell } = usePage();
  const closed = list.rows.filter(({ late }) => late?.isClosed).map(({ id }) => id);
  if (!closed.length) return null;
  return (
    <div className={css['bar']}>
      <button type="button" className={css['main']} onClick={() => tell(reopened(classId, closed))}>
        {closed.length === 1 ? 'Reopen It, Marked Late' : `Reopen These ${closed.length}, Marked Late`}
      </button>
    </div>
  );
}

function Heads({ page }: { readonly page: Bulk }) {
  const { list, bulk, setBulk } = page;
  const sortable = (sort: BulkSort, note = '') => (
    <Head sort={sort} page={page} note={note}>
      {SORTS[sort]}
    </Head>
  );
  return (
    <thead>
      <tr>
        <th aria-label="Order" />
        <th>
          <input
            type="checkbox"
            aria-label={LABELS.selectAll}
            checked={list.isAllTicked}
            onChange={({ target }) => setBulk(pressTickAll(bulk, list.rows, target.checked))}
          />
        </th>
        {sortable('title')}
        {list.modules.length > 0 && sortable('module')}
        {list.categories.length > 0 &&
          sortable('category', list.categories.some(({ weight }) => !weight) ? LABELS.zeroNote : '')}
        {sortable('assigned', list.studentsHavePage ? LABELS.seenNote : '')}
        {sortable('due')}
        {sortable('factor')}
        <th scope="col">{LABELS.scoring}</th>
        {list.takesWork && <th scope="col">{LABELS.studentsSend}</th>}
        {list.takesWork && <th scope="col">{LABELS.lateWork}</th>}
        <th aria-label={LABELS.open} />
      </tr>
    </thead>
  );
}

function Head(props: {
  readonly page: Bulk;
  readonly sort: BulkSort;
  readonly note: string;
  readonly children: ReactNode;
}) {
  const { bulk, setBulk } = props.page;
  const isOn = bulk.sort === props.sort;
  const way = bulk.isDown ? 'descending' : 'ascending';
  return (
    <th scope="col" aria-sort={isOn ? way : 'none'}>
      <button type="button" onClick={() => setBulk(pressSort(bulk, props.sort))}>
        {props.children}
        {isOn && <span aria-hidden="true"> {bulk.isDown ? '↓' : '↑'}</span>}
      </button>
      {props.note && <span className={css['note']}>{props.note}</span>}
    </th>
  );
}
