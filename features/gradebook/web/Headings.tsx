import type { KeyboardEvent, MouseEvent, RefObject } from 'react';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { Category } from '../../../data-api/assessments.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { Column } from '../../../data-api/columns.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { headingBadges, NEEDS_CATEGORY, NEEDS_CATEGORY_TIP } from '../model/columnTitle.ts';
import type { Group, GridColumn } from '../model/gridColumns.ts';
import { EDGE } from '../model/gridSize.ts';
import { headingAfter } from '../model/moves.ts';
import type { About } from './HeadingTip.tsx';
import { HeadingTip } from './HeadingTip.tsx';
import css from './Headings.module.css';
import { isMenuKey } from './menuPoint.ts';
import { ReturnButton } from './ReturnButton.tsx';

/** Shows what a heading stands for in full, under it. Null puts it away. */
type OnAbout = (on: HTMLElement | null, about?: About) => void;

/** Says how tall it is, without the line under it, now and whenever that changes. */
function useHeight(of: RefObject<HTMLElement | null>, onHeight: (height: number) => void): void {
  useLayoutEffect(() => {
    const element = of.current;
    if (!element) return undefined;
    const measure = () => onHeight(element.getBoundingClientRect().height - EDGE);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, [of, onHeight]);
}

/** The codes are one Tab stop: the arrows go on along them. */
function useCodeStop(head: RefObject<HTMLElement | null>, count: number) {
  const [stop, setStop] = useState(0);
  const onArrow = (event: KeyboardEvent) => {
    const isCode = event.target instanceof HTMLElement && event.target.dataset['column'] !== undefined;
    const next = isCode ? headingAfter(stop, event.key, count) : null;
    if (next === null) return;
    event.preventDefault();
    setStop(next);
    head.current?.querySelector<HTMLElement>(`[data-column='${next}']`)?.focus({ focusVisible: true });
  };
  return { stop, setStop, onArrow };
}

interface Props {
  readonly classId: ClassId;
  /** The students shown, whose grades a heading returns. */
  readonly students: readonly StudentId[];
  readonly groups: readonly Group[];
  readonly names: number;
  readonly lit: number | null;
  /** The corner beside them holds one more line. */
  readonly hasPicker: boolean;
  readonly assessmentPage: (assessmentId: AssessmentId) => string;
  readonly onHeight: (height: number) => void;
  readonly onMenu: (event: MouseEvent | KeyboardEvent) => void;
}

/** The assessments across the top, and under each the competencies or criteria it is marked on. Every one is drawn: they
    are as tall as the tallest needs, and the grid starts below that. */
export function Headings(props: Props) {
  const { groups, names, lit } = props;
  const head = useRef<HTMLDivElement>(null);
  const categories = useDoor(() => readCategories(props.classId));
  const [tip, setTip] = useState<{ readonly on: HTMLElement; readonly about: About } | null>(null);
  useHeight(head, props.onHeight);
  const columns = groups.flatMap(group => group.columns);
  const { stop, setStop, onArrow } = useCodeStop(head, columns.length);
  const onAbout: OnAbout = (on, about) => setTip(on && about ? { on, about } : null);
  const openMenu = (event: MouseEvent | KeyboardEvent) => {
    setTip(null);
    props.onMenu(event);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (isMenuKey(event)) return openMenu(event);
    if (event.key === 'Escape') setTip(null);
    else onArrow(event);
  };
  return (
    <div
      ref={head}
      role="row"
      aria-rowindex={1}
      className={css['headings']}
      style={{ paddingLeft: names }}
      data-picker={props.hasPicker || undefined}
      onContextMenu={openMenu}
      onKeyDown={onKeyDown}
    >
      {groups.map(group => (
        <GroupHeading
          key={group.assessment.id}
          classId={props.classId}
          students={props.students}
          group={group}
          category={categories.find(({ id }) => id === group.assessment.categoryId)}
          href={props.assessmentPage(group.assessment.id)}
          first={columns.findIndex(({ key }) => key === group.columns[0]?.key)}
          lit={lit}
          stop={Math.min(stop, columns.length - 1)}
          onStop={setStop}
          onAbout={onAbout}
        />
      ))}
      {tip && <HeadingTip {...tip} onGone={() => setTip(null)} />}
    </div>
  );
}

interface GroupProps extends Pick<Props, 'classId' | 'students'> {
  readonly group: Group;
  readonly category: Category | undefined;
  readonly href: string;
  /** Its first column's place in the grid. */
  readonly first: number;
  readonly lit: number | null;
  /** The one heading Tab stops at. */
  readonly stop: number;
  readonly onStop: (column: number) => void;
  readonly onAbout: OnAbout;
}

const GroupHeading = memo(function GroupHeading(props: GroupProps) {
  const { group, first, onAbout } = props;
  const { assessment, columns, width } = group;
  const link = useRef<HTMLAnchorElement>(null);
  const about = { code: '', words: assessment.title, folder: '', iCan: [] };
  // Only a title that is cut short needs saying in full.
  const showTitle = (on: HTMLElement) => on.scrollHeight > on.clientHeight + 1 && onAbout(on, about);
  return (
    <div
      role="columnheader"
      aria-colindex={first + 2}
      aria-colspan={columns.length}
      className={css['group']}
      style={{ width }}
      data-title={first}
    >
      <div className={css['title']}>
        <a
          ref={link}
          href={props.href}
          className={css['link']}
          data-title={first}
          onPointerEnter={event => showTitle(event.currentTarget)}
          onPointerLeave={() => onAbout(null)}
          onFocus={event => showTitle(event.currentTarget)}
          onBlur={() => onAbout(null)}
        >
          {assessment.title}
        </a>
        <Details group={group} category={props.category} />
        <ReturnButton
          classId={props.classId}
          assessmentId={assessment.id}
          students={props.students}
          onReturned={() => link.current?.focus({ preventScroll: true })}
        />
        <div className={css['stripe']} style={{ background: assessment.colour || 'var(--border)' }} />
      </div>
      <div className={css['codes']}>
        {columns.map((column, i) => (
          <Code key={column.key} {...props} column={column} at={first + i} />
        ))}
      </div>
    </div>
  );
});

/** Its category, its day, what it is out of and how many times it counts. */
function Details({ group, category }: Pick<GroupProps, 'group' | 'category'>) {
  const { needsCategory, assignedShort } = group.assessment;
  return (
    <div className={css['details']}>
      {needsCategory && (
        <span className={css['needs']} title={NEEDS_CATEGORY_TIP}>
          {NEEDS_CATEGORY}
        </span>
      )}
      {category && (
        <span
          className={css['pill']}
          style={{ background: category.pill.fill, color: category.pill.words }}
          title={category.name}
        >
          {category.name}
        </span>
      )}
      <span className={css['date']}>{assignedShort}</span>
      {headingBadges(group.assessment).map(badge => (
        <span key={badge} className={css['badge']}>
          {badge}
        </span>
      ))}
    </div>
  );
}

const aboutOf = ({ isCode, name, about, folder, iCan }: Column): About => ({
  code: isCode ? name : '',
  words: about,
  folder,
  iCan,
});

function Code(props: GroupProps & { readonly column: GridColumn; readonly at: number }) {
  const { at, onAbout, onStop } = props;
  const { row, width } = props.column;
  if (!row) return null;
  const show = (on: HTMLElement) => onAbout(on, aboutOf(row));
  return (
    <button
      type="button"
      className={css['code']}
      style={{ width, color: row.colour }}
      tabIndex={at === props.stop ? 0 : -1}
      aria-label={row.isCode && row.about !== row.name ? `${row.name}: ${row.about}` : row.about}
      data-column={at}
      data-title={at}
      data-named={!row.isCode || undefined}
      data-long={row.name.length > 5 || undefined}
      data-lit={at === props.lit || undefined}
      onPointerEnter={event => show(event.currentTarget)}
      onPointerLeave={() => onAbout(null)}
      onClick={event => show(event.currentTarget)}
      onFocus={event => {
        onStop(at);
        show(event.currentTarget);
      }}
      onBlur={() => onAbout(null)}
    >
      {row.name}
    </button>
  );
}
