import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { Category } from '../../../data-api/assessments.ts';
import type { ClassCompetencies, Module } from '../../../data-api/competencies.ts';
import type { FolderId } from '../../../data-api/ids.ts';
import { FilterPanel as Panel, Tick, TickList } from '../../../ui/FilterPanel.tsx';
import { folderTick, toggleFolder } from '../../../data-api/ticks.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { Filters } from '../model/filters.ts';
import { cleared, hasFilters, toggled } from '../model/filters.ts';
import { LABELS } from '../model/labels.ts';
import css from './FilterPanel.module.css';

interface Props {
  readonly categories: readonly Category[];
  readonly modules: readonly Module[];
  readonly competencies: ClassCompetencies;
  readonly filters: Filters;
  readonly onFilters: (filters: Filters) => void;
}

/** What the columns can be filtered by: a list for each thing the class has. It stays open while boxes are ticked. */
export function FilterPanel(props: Props) {
  const { categories, modules, competencies, filters, onFilters } = props;
  return (
    <Panel
      label={LABELS.filter}
      clearLabel={LABELS.clearFilters}
      canClear={hasFilters(filters)}
      onClear={() => onFilters(cleared(filters))}
    >
      <Choices
        name={LABELS.category}
        choices={categories.map(({ id, name, pill }) => ({ id, name, colour: pill.words }))}
        ticked={filters.categories}
        onTicked={ticked => onFilters({ ...filters, categories: ticked })}
      />
      {competencies.folders.length + competencies.loose.length > 0 && (
        <TickList name={LABELS.competencies}>
          <Competencies {...props} />
        </TickList>
      )}
      <Choices
        name={LABELS.modules}
        choices={modules}
        ticked={filters.modules}
        onTicked={ticked => onFilters({ ...filters, modules: ticked })}
      />
    </Panel>
  );
}

/** A list of the class's categories or modules, each with its colour. */
function Choices<Id extends string>(props: {
  readonly name: string;
  readonly choices: readonly { readonly id: Id; readonly name: string; readonly colour: string }[];
  readonly ticked: readonly Id[];
  readonly onTicked: (ticked: readonly Id[]) => void;
}) {
  if (!props.choices.length) return null;
  return (
    <TickList name={props.name}>
      {props.choices.map(({ id, name, colour }) => (
        <Tick
          key={id}
          name={name}
          dot={colour}
          tick={props.ticked.includes(id) ? 'all' : 'none'}
          onTick={() => props.onTicked(toggled(props.ticked, id))}
        />
      ))}
    </TickList>
  );
}

/** The class's folders, each opening to its competencies, then the ones in no folder. */
function Competencies({ competencies, filters, onFilters }: Props) {
  const [open, setOpen] = useState<readonly FolderId[]>([]);
  const ticked = filters.competencies;
  const box = ({ id, name }: ClassCompetencies['loose'][number], isInside: boolean) => (
    <Tick
      key={id}
      name={name}
      isInside={isInside}
      tick={ticked.includes(id) ? 'all' : 'none'}
      onTick={() => onFilters({ ...filters, competencies: toggled(ticked, id) })}
    />
  );
  return (
    <>
      {competencies.folders.map(folder => {
        const isOpen = open.includes(folder.id);
        const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
          if (event.key !== (isOpen ? 'ArrowLeft' : 'ArrowRight')) return;
          event.preventDefault();
          setOpen(toggled(open, folder.id));
          if (isOpen) event.currentTarget.querySelector<HTMLElement>('[role=checkbox]')?.focus();
        };
        return (
          // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- → and ←, from the boxes inside it
          <div key={folder.id} onKeyDown={onKeyDown}>
            <div className={css['head']}>
              <Tick
                name={folder.name}
                tick={folderTick(folder, ticked)}
                onTick={() => onFilters({ ...filters, competencies: toggleFolder(folder, ticked) })}
              />
              <button
                type="button"
                className={css['open']}
                aria-expanded={isOpen}
                aria-label={`Competencies in ${folder.name}`}
                onClick={() => setOpen(toggled(open, folder.id))}
              >
                <Icon name="next" />
              </button>
            </div>
            {isOpen && folder.competencies.map(competency => box(competency, true))}
          </div>
        );
      })}
      {competencies.loose.map(competency => box(competency, false))}
    </>
  );
}
