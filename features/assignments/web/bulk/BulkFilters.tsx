import type { ModuleId } from '../../../../data-api/ids.ts';
import { Picker } from '../../../../ui/Picker.tsx';
import type { BulkAsked } from '../../model/bulk.ts';
import { LABELS } from '../../model/labels.ts';
import css from './BulkEdit.module.css';
import type { Bulk } from './useBulk.ts';

const ALL = { id: '', name: LABELS.all } as const;

/** The list's own filters, over the search and filters in the toolbar, and how many rows are left. */
export function BulkFilters({ page }: { readonly page: Bulk }) {
  const { list, bulk, setBulk } = page;
  const set = (to: Partial<BulkAsked>) => setBulk({ ...bulk, ...to });
  const { modules, terms } = list;
  return (
    <div className={css['filters']} role="group" aria-label={LABELS.listFilters}>
      {modules.length > 0 && (
        <span data-on={bulk.module !== '' || undefined}>
          {LABELS.module}
          <Picker<ModuleId | '' | 'none'>
            isSmall
            label={LABELS.module}
            choices={[ALL, { id: 'none', name: LABELS.noModule } as const, ...modules]}
            chosen={bulk.module}
            onChoose={module => set({ module })}
          />
        </span>
      )}
      {terms.length > 0 && (
        <span data-on={bulk.term !== null || undefined}>
          {LABELS.term}
          <Picker
            isSmall
            label={LABELS.term}
            choices={[ALL, ...terms.map(({ number, name }) => ({ id: String(number), name }))]}
            chosen={bulk.term === null ? '' : String(bulk.term)}
            onChoose={term => set({ term: term === '' ? null : Number(term) })}
          />
        </span>
      )}
      <span data-on={bulk.scoring !== '' || undefined}>
        {LABELS.scoring}
        <Picker
          isSmall
          label={LABELS.scoring}
          choices={[ALL, ...list.scorings]}
          chosen={bulk.scoring}
          onChoose={scoring => set({ scoring })}
        />
      </span>
      <Only name={LABELS.noDue} isOn={bulk.isNoDue} onSet={isNoDue => set({ isNoDue })} />
      {list.hasDrafts && <Only name={LABELS.drafts} isOn={bulk.isDrafts} onSet={isDrafts => set({ isDrafts })} />}
      {list.hasClosed && <Only name={LABELS.closed} isOn={bulk.isClosed} onSet={isClosed => set({ isClosed })} />}
      <span className={css['count']}>
        {list.rows.length} of {list.total}
      </span>
    </div>
  );
}

const Only = (props: { readonly name: string; readonly isOn: boolean; readonly onSet: (isOn: boolean) => void }) => (
  <label data-on={props.isOn || undefined}>
    <input type="checkbox" checked={props.isOn} onChange={({ target }) => props.onSet(target.checked)} />
    {props.name}
  </label>
);
