import { useEffect, useRef, useState } from 'react';
import type { AssignView } from '../../../data-api/assignView.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import { readPicker } from '../../../data-api/classes.ts';
import { openClass } from '../../../data-api/open.ts';
import { readOtherClasses, readSections } from '../../../data-api/otherClasses.ts';
import { hasDeleted } from '../../../data-api/recentlyDeleted.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Action } from '../../../ui/ActionMenu.tsx';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { ClassPicker } from '../../../ui/ClassPicker.tsx';
import { FilterChips } from '../../../ui/FilterChips.tsx';
import { FilterPanel, Tick, TickList } from '../../../ui/FilterPanel.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { SearchFilter } from '../../../ui/SearchFilter.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { WorkShow } from '../model/asked.ts';
import {
  clearFilters,
  hasFilters,
  openOnly,
  pressCategory,
  pressShow,
  pressUngraded,
  searchFor,
} from '../model/asked.ts';
import { LABELS } from '../model/labels.ts';
import type { WorkList } from '../model/list.ts';
import { ICONS } from './icons.tsx';
import { usePage } from './pageContext.ts';
import css from './Toolbar.module.css';
import { ViewSwitch } from './ViewSwitch.tsx';

/** Over the list: which class and view, who and what is shown, and the ways to make work. */
export function Toolbar(props: {
  readonly list: WorkList;
  readonly view: AssignView;
  readonly onView: (view: AssignView) => void;
  /** The student list isn't beside the page, so the class is picked here. */
  readonly hasPicker: boolean;
  /** The choice of Show's that the pointer rests on. */
  readonly onPreview: (show: WorkShow | null) => void;
  /** Null for the whole class again. */
  readonly onStudent: (student: null) => void;
  readonly onRubrics: () => void;
  readonly onDeleted: () => void;
  readonly onAddFrom: () => void;
}) {
  const { list, view } = props;
  const { classId, asked } = usePage();
  const classes = useDoor(() => readPicker(classId));
  const filter = useRef<HTMLButtonElement>(null);
  return (
    <div className={css['bar']}>
      {props.hasPicker && <ClassPicker classes={classes} chosen={classId} open={openClass} />}
      <Sections />
      <ViewSwitch view={view} onView={props.onView} />
      <Search button={filter} />
      {view === 'assess' && list.show && <ShowControl show={list.show} onPreview={props.onPreview} />}
      <Chips list={list} onGone={() => filter.current?.focus()} />
      <span className={css['ends']}>
        {asked.student && (
          <button type="button" className={css['all']} onClick={() => props.onStudent(null)}>
            {LABELS.showAllStudents}
          </button>
        )}
        <span className={css['more']}>
          <More {...props} />
        </span>
        <MakeNew mayMakeQuiz={list.mayMakeQuiz} onAddFrom={props.onAddFrom} />
      </span>
    </div>
  );
}

/** A class with one to three other sections: a press goes to that one. */
function Sections() {
  const { classId, openClass: open } = usePage();
  const sections = useDoor(() => readSections(classId));
  if (!sections.length) return null;
  return (
    <span className={css['sections']}>
      <Segments
        label={LABELS.sections}
        kind="toggles"
        segments={sections.map(({ id, name, shortName }) => ({ id, name: shortName, tip: name }))}
        chosen={classId}
        onChoose={id => id !== classId && open(id, null)}
      />
    </span>
  );
}

/** What is typed shows at once, and the list follows once typing has rested this long, in milliseconds. */
const RESTS = 200;

function useSearching() {
  const { asked, change } = usePage();
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    if (typed === null) return undefined;
    const timer = setTimeout(() => {
      change(was => searchFor(was, typed));
      setTyped(null);
    }, RESTS);
    return () => clearTimeout(timer);
  }, [typed, change]);
  return { text: typed ?? asked.search, onType: setTyped };
}

function Search({ button }: { readonly button: { current: HTMLButtonElement | null } }) {
  const { classId, asked, change } = usePage();
  const { text, onType } = useSearching();
  const categories = useDoor(() => readCategories(classId));
  return (
    <SearchFilter
      search={{
        label: LABELS.searchLabel,
        placeholder: LABELS.search,
        clearLabel: LABELS.clearSearch,
        text,
        onType,
      }}
      filterLabel={LABELS.filter}
      isOn={hasFilters(asked)}
      button={button}
    >
      <FilterPanel
        label={LABELS.filterLabel}
        clearLabel={LABELS.clearFilters}
        canClear={hasFilters(asked)}
        onClear={() => change(clearFilters)}
      >
        <TickList name={LABELS.category}>
          {categories.map(({ id, name, pill }) => (
            <Tick
              key={id}
              name={name}
              dot={pill.words}
              tick={asked.categories.includes(id) ? 'all' : 'none'}
              onTick={() => change(was => pressCategory(was, id))}
            />
          ))}
          <Tick
            name={LABELS.ungradedOnly}
            tick={asked.isUngradedOnly ? 'all' : 'none'}
            onTick={() => change(pressUngraded)}
          />
        </TickList>
      </FilterPanel>
    </SearchFilter>
  );
}

/** To Grade holds two digits' room, so a count going from 9 to 10 moves nothing. */
const BADGES = {
  all: { look: 'blue' },
  submitted: { look: 'blue' },
  toGrade: { look: 'blue', digits: 2, hidesNone: true },
  toReturn: { look: 'amber', digits: 2 },
  notIn: { look: 'blue' },
} as const;

function ShowControl(props: {
  readonly show: NonNullable<WorkList['show']>;
  readonly onPreview: (show: WorkShow | null) => void;
}) {
  const { show, onPreview } = props;
  const { change } = usePage();
  return (
    <Segments
      label={LABELS.show}
      kind="toggles"
      wraps
      segments={show.choices.map(({ id, name, tip, count }) => ({
        id,
        name,
        tip,
        ...(count !== null && { badge: { count, ...BADGES[id] } }),
      }))}
      chosen={show.chosen}
      onChoose={id => {
        onPreview(null);
        change(was => pressShow(was, id));
      }}
      onRest={id => onPreview(id === show.chosen || id === 'all' ? null : id)}
    />
  );
}

/** A chip for each filter that is on. A press takes it off, and the keyboard goes to Filter. */
function Chips({ list, onGone }: { readonly list: WorkList; readonly onGone: () => void }) {
  const { change } = usePage();
  return (
    <FilterChips
      chips={list.filters.map(({ categoryId, name }) => ({
        key: categoryId ?? 'ungraded',
        text: name,
        tip: LABELS.removeFilter,
        label: `${LABELS.removeFilter}: ${name}`,
        categoryId,
      }))}
      onRemove={({ categoryId }) => {
        change(was => (categoryId ? pressCategory(was, categoryId) : pressUngraded(was)));
        onGone();
      }}
    />
  );
}

function More(props: Parameters<typeof Toolbar>[0]) {
  const { list, view } = props;
  const { classId, change } = usePage();
  const isDeletedShown = useDoor(() => hasDeleted(classId));
  const cards = [...list.folders.flatMap(folder => folder.cards), ...list.loose].map(({ id }) => id);
  const isAssess = view === 'assess';
  const actions: readonly Action[] = [
    ...(isAssess && list.mayExpand
      ? [{ name: LABELS.expandAll, icon: ICONS.expand, onChoose: () => change(was => openOnly(was, cards)) }]
      : []),
    ...(isAssess && list.mayCollapse
      ? [{ name: LABELS.collapseAll, icon: ICONS.collapse, onChoose: () => change(was => openOnly(was, [])) }]
      : []),
    { name: LABELS.rubrics, icon: 'rubric', onChoose: props.onRubrics },
    ...(isDeletedShown ? [{ name: LABELS.recentlyDeleted, icon: 'trash' as const, onChoose: props.onDeleted }] : []),
  ];
  return <ActionMenu label={LABELS.more} actions={actions} />;
}

/** + New Assessment, and ▾ for the other ways where there are any. */
function MakeNew(props: { readonly mayMakeQuiz: boolean; readonly onAddFrom: () => void }) {
  const { classId, ways } = usePage();
  const hasOthers = useDoor(() => readOtherClasses(classId).length > 0);
  const actions: readonly Action[] = [
    ...(props.mayMakeQuiz ? [{ name: LABELS.quiz, icon: ICONS.quiz, onChoose: () => ways.go(ways.quizPage) }] : []),
    ...(hasOthers ? [{ name: LABELS.addFromClass, icon: ICONS.bringIn, onChoose: props.onAddFrom }] : []),
  ];
  return (
    <>
      <a
        className={css['new']}
        href={ways.newPage}
        data-joined={actions.length > 0 || undefined}
        aria-label={LABELS.makeAssessment}
      >
        + <span className={css['long']}>{LABELS.makeAssessment}</span>
        <span className={css['short']}>New</span>
      </a>
      {actions.length > 0 && (
        <ActionMenu label={LABELS.waysToAdd} actions={actions} isJoined>
          <Icon name="chevron" />
        </ActionMenu>
      )}
    </>
  );
}
