import type { RefObject } from 'react';
import { useRef } from 'react';
import { readPicker } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { FilterChips } from '../../../ui/FilterChips.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { SearchFilter } from '../../../ui/SearchFilter.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { hasFilters } from '../model/filters.ts';
import type { View } from '../model/gridColumns.ts';
import type { Show } from '../model/waiting.ts';
import { LABELS } from '../model/labels.ts';
import type { TodayAt } from './Gradebook.tsx';
import { FilterPanel } from './FilterPanel.tsx';
import { MoreMenu } from './MoreMenu.tsx';
import css from './Toolbar.module.css';
import type { useGradebook } from './useGradebook.ts';

type Page = ReturnType<typeof useGradebook>;

const VIEWS = [
  { id: 'scores', name: LABELS.scores },
  { id: 'competencies', name: LABELS.competencies },
] as const;

/** To Grade holds two digits' room: a filter can take it from 30 to 4. */
const BADGES = {
  all: { look: 'blue' },
  toGrade: { look: 'blue', digits: 2 },
  toReturn: { look: 'amber' },
  questions: { look: 'blue' },
} as const;

/** Over the grid: which class, which view, who and what is shown, and + New Assessment. */
export function Toolbar(props: {
  readonly classId: ClassId;
  readonly page: Page;
  readonly view: View;
  readonly onView: (view: View) => void;
  /** The kind of work Show's pointer rests on. */
  readonly onPreview: (show: Show) => void;
  readonly todayAt: TodayAt;
  readonly onPrint: (filtered: Page['filtered']) => void;
}) {
  const { classId, page } = props;
  const classes = useDoor(() => readPicker(classId));
  const filter = useRef<HTMLButtonElement>(null);
  return (
    <div className={css['bar']}>
      <div className={css['class']}>
        <Picker
          label="Select course"
          choices={classes}
          chosen={classId}
          onChoose={id => {
            openClass(id).catch(reportError);
          }}
        />
      </div>
      <Segments label={LABELS.viewMode} kind="tabs" segments={VIEWS} chosen={props.view} onChoose={props.onView} />
      <Search page={page} button={filter} />
      <ShowControl page={page} onPreview={props.onPreview} />
      <Chips page={page} onGone={() => filter.current?.focus()} />
      <div className={css['more']}>
        <MoreMenu classId={classId} onPrint={() => props.onPrint(page.filtered)} />
      </div>
      <a className={css['new']} href={props.todayAt('/assignments', { course: classId, new: '1' })}>
        {LABELS.newAssessment}
      </a>
    </div>
  );
}

/** All, and each kind of work with something waiting. Resting on one dims what it would hide. */
function ShowControl({ page, onPreview }: { readonly page: Page; readonly onPreview: (show: Show) => void }) {
  if (!page.showChoices.length) return null;
  return (
    <Segments
      label={LABELS.show}
      kind="toggles"
      segments={page.showChoices.map(({ id, name, tip, count }) => ({
        id,
        name,
        tip,
        ...(count !== null && { badge: { count, ...BADGES[id] } }),
      }))}
      chosen={page.show}
      onChoose={id => {
        onPreview('all');
        page.onShow(id);
      }}
      onRest={id => onPreview(id === page.show ? 'all' : (id ?? 'all'))}
    />
  );
}

/** Search, with Filter at its end and the panel Filter opens. */
function Search({ page, button }: { readonly page: Page; readonly button: RefObject<HTMLButtonElement | null> }) {
  return (
    <SearchFilter
      search={{
        label: LABELS.searchStudents,
        placeholder: LABELS.search,
        clearLabel: LABELS.clearSearch,
        text: page.search,
        onType: page.setSearch,
      }}
      filterLabel={LABELS.filter}
      isOn={hasFilters(page.filters)}
      button={button}
    >
      <FilterPanel {...page.has} filters={page.filters} onFilters={page.setFilters} />
    </SearchFilter>
  );
}

/** A chip for each filter that is on. A press takes it off, and the keyboard goes to Filter. */
function Chips({ page, onGone }: { readonly page: Page; readonly onGone: () => void }) {
  return (
    <FilterChips
      chips={page.chips.map(({ key, text, without }) => {
        const does = key === 'students' ? LABELS.showAllStudents : LABELS.removeFilter;
        return { key, text, tip: does, label: key === 'students' ? does : `${does}: ${text}`, without };
      })}
      onRemove={({ without }) => {
        page.setFilters(without);
        onGone();
      }}
    />
  );
}
