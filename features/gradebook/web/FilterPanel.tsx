import type { KeyboardEvent, ReactNode } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Category } from '../../../data-api/assessments.ts';
import type { ClassCompetencies, Module } from '../../../data-api/competencies.ts';
import type { FolderId } from '../../../data-api/ids.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { Filters } from '../model/filters.ts';
import { folderTick, NO_FILTERS, toggled, toggleFolder } from '../model/filters.ts';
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
  const panel = useInWindow();
  const isOff = !filters.categories.length && !filters.competencies.length && !filters.modules.length;
  return (
    <div ref={panel} className={css['panel']} role="group" aria-label={LABELS.filter}>
      <div className={css['lists']}>
        <Choices
          name={LABELS.category}
          choices={categories.map(({ id, name, pill }) => ({ id, name, colour: pill.words }))}
          ticked={filters.categories}
          onTicked={ticked => onFilters({ ...filters, categories: ticked })}
        />
        {competencies.folders.length + competencies.loose.length > 0 && (
          <List name={LABELS.competencies}>
            <Competencies {...props} />
          </List>
        )}
        <Choices
          name={LABELS.modules}
          choices={modules}
          ticked={filters.modules}
          onTicked={ticked => onFilters({ ...filters, modules: ticked })}
        />
      </div>
      <div className={css['foot']}>
        <button
          type="button"
          className={css['clear']}
          disabled={isOff}
          onClick={() => {
            onFilters({ ...NO_FILTERS, students: filters.students });
            panel.current?.querySelector<HTMLElement>('[role=checkbox]')?.focus();
          }}
        >
          {LABELS.clearFilters}
        </button>
      </div>
    </div>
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
    <List name={props.name}>
      {props.choices.map(({ id, name, colour }) => (
        <Box
          key={id}
          name={name}
          dot={colour}
          tick={props.ticked.includes(id) ? 'all' : 'none'}
          onTick={() => props.onTicked(toggled(props.ticked, id))}
        />
      ))}
    </List>
  );
}

/** ↑ and ↓ move through a list's boxes, round from the last to the first. */
function moveInList(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const boxes = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=checkbox]')];
  const at = boxes.findIndex(box => box === event.target);
  if (at < 0) return;
  event.preventDefault();
  boxes[(at + (event.key === 'ArrowDown' ? 1 : -1) + boxes.length) % boxes.length]?.focus({ focusVisible: true });
}

const List = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys, from the boxes inside it
  <div className={css['list']} role="group" aria-label={name} onKeyDown={moveInList}>
    <span className={css['heading']}>{name}</span>
    <div className={css['boxes']}>{children}</div>
  </div>
);

function Box(props: {
  readonly name: string;
  readonly dot?: string;
  readonly tick: 'all' | 'some' | 'none';
  readonly isInside?: boolean;
  readonly onTick: () => void;
}) {
  const { name, dot, tick } = props;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={tick === 'some' ? 'mixed' : tick === 'all'}
      className={css['box']}
      data-inside={props.isInside || undefined}
      onClick={props.onTick}
    >
      <span className={css['tick']} />
      {dot && <span className={css['dot']} style={{ background: dot }} />}
      <span className={css['name']}>{name}</span>
    </button>
  );
}

/** The class's folders, each opening to its competencies, then the ones in no folder. */
function Competencies({ competencies, filters, onFilters }: Props) {
  const [open, setOpen] = useState<readonly FolderId[]>([]);
  const ticked = filters.competencies;
  const box = ({ id, name }: ClassCompetencies['loose'][number], isInside: boolean) => (
    <Box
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
              <Box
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

/** Slides the panel left when it would run off the window, and gives its lists only the room there is below. */
function useInWindow() {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const element = panel.current;
      if (!element) return;
      element.style.left = '0';
      const { left, right, top } = element.getBoundingClientRect();
      element.style.left = `${-Math.max(0, Math.min(right - innerWidth + 8, left - 8))}px`;
      // 96 px is the lists' heading and the foot.
      element.style.setProperty('--room', `${Math.max(120, Math.min(374, innerHeight - top - 8 - 96))}px`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);
  return panel;
}
