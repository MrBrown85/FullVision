import type { AssessmentList } from '../model/assessments.ts';
import { LABELS } from '../model/labels.ts';
import type { PartOf } from '../model/report.ts';
import { PartTitle, TakeOff } from './Handles.tsx';
import css from './Parts.module.css';
import type { Cut } from './pieces.ts';

type Column = AssessmentList['columns'][number];
type Group = AssessmentList['groups'][number];
type WorkRow = Group['rows'][number];
/** A heading, or a row under one. */
type Line = { readonly group: Group; readonly row: WorkRow | null };

const linesOf = ({ groups }: AssessmentList): readonly Line[] =>
  groups.flatMap(group => [
    ...(group.heading ? [{ group, row: null }] : []),
    ...group.rows.map(row => ({ group, row })),
  ]);

/** Wide enough for the longest of what each column holds, in either typeface a report prints in. */
function widthsOf({ columns, groups }: AssessmentList, isTwoColumns: boolean): string {
  const longest = (at: number) =>
    Math.max(0, ...groups.flatMap(({ rows }) => rows.map(({ cells }) => cells[at]?.length ?? 0)));
  const wide = ({ key, title }: Column, at: number): string => {
    const px = Math.ceil(Math.max(longest(at), title.length) * 7.4) + 4;
    switch (key) {
      case 'title':
        return `minmax(${isTwoColumns ? 0 : 200}px, 1fr)`;
      case 'category':
        return `minmax(100px, ${Math.min(px, 210)}px)`;
      case 'number':
        return `${Math.max(22, px)}px`;
      case 'date':
        return `${Math.max(48, px)}px`;
      case 'word':
        return `${Math.max(70, px)}px`;
      case 'result':
      case 'score':
        return `${Math.max(title === 'Result' ? 80 : 48, px)}px`;
      case 'outOf':
      case 'percent':
        return `${Math.max(48, px)}px`;
      case 'note':
        return `${longest(at) ? Math.max(36, px) : 0}px`;
    }
  };
  return columns.map(wide).join(' ');
}

const LEFT: readonly Column['key'][] = ['date', 'title', 'category', 'result', 'word', 'note'];

/** Assessments, or Missing Work. */
export function WorkList({ part, cut }: { readonly part: PartOf<'assessments'>; readonly cut: Cut }) {
  const { list, isTwoColumns } = part;
  const lines = linesOf(list);
  const to = Math.min(cut.to, lines.length);
  const turn = cut.turn ?? to;
  const column = (from: number, end: number) => <Lines part={part} lines={lines} from={from} to={end} />;
  return (
    <div className={css['list']}>
      <PartTitle of={part.key} title={part.title} isContinued={cut.from > 0} />
      {list.noneAsOf ? (
        <p className={css['group']}>
          {/* `data-print-date`: another day alone is no change since the last print (reportCopies.ts, markOfPages). */}
          {LABELS.none}{' '}
          <span className={css['light']} data-print-date>
            {list.noneAsOf}
          </span>
        </p>
      ) : isTwoColumns ? (
        <div className={css['halves']}>
          {column(cut.from, turn)}
          {turn < to && column(turn, to)}
        </div>
      ) : (
        column(cut.from, to)
      )}
    </div>
  );
}

function Lines(props: {
  readonly part: PartOf<'assessments'>;
  readonly lines: readonly Line[];
  readonly from: number;
  readonly to: number;
}) {
  const { part, lines, from, to } = props;
  const { columns } = part.list;
  const style = { '--columns': widthsOf(part.list, part.isTwoColumns) };
  const first = lines[from];
  return (
    <div>
      <div className={`${css['row']} ${css['heads']}`} style={style}>
        {columns.map(({ key, title }) => (
          <span key={key} className={LEFT.includes(key) ? undefined : css['right']}>
            {title}
          </span>
        ))}
      </div>
      {first?.row && first.group.heading && (
        <p className={css['group']}>
          {first.group.heading}
          {from > 0 && ' (continued)'}
        </p>
      )}
      {lines.slice(from, to).map(({ group, row }) =>
        row ? (
          <div
            key={`${group.heading} ${row.id}`}
            className={css['row']}
            style={style}
            data-cut
            data-again={group.heading ? '' : undefined}
          >
            <TakeOff part={part.key} row={{ id: row.id, name: row.cells[titleAt(columns)] ?? '' }} />
            {row.cells.map((cell, at) => (
              <Cell key={columns[at]?.key} column={columns[at]} status={row.status} text={cell} />
            ))}
          </div>
        ) : (
          <p key={group.heading} className={css['group']} data-cut data-heading>
            {group.heading}
            {group.grade && <span className={css['light']}>{group.grade}</span>}
          </p>
        ),
      )}
    </div>
  );
}

const titleAt = (columns: readonly Column[]) => columns.findIndex(({ key }) => key === 'title');

function Cell(props: {
  readonly column: Column | undefined;
  readonly status: WorkRow['status'];
  readonly text: string;
}) {
  const { column, status, text } = props;
  const key = column?.key ?? 'title';
  const isFlag = key === 'number' || key === 'note' || (status !== null && key === 'result');
  const look = [
    key === 'title' || key === 'category' ? css['long'] : LEFT.includes(key) ? css['nowrap'] : css['right'],
    isFlag && css['bold'],
  ];
  return <span className={look.filter(Boolean).join(' ')}>{text}</span>;
}
