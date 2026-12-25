import type { ReactNode } from 'react';
import type { PartOf } from '../model/report.ts';
import type { StandingRow } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import { PartTitle, TakeOff } from './Handles.tsx';
import css from './Parts.module.css';
import type { Cut } from './pieces.ts';
import { within } from './pieces.ts';

/** More rows than this stand side by side. */
const MOST_ROWS = 12;

/** Proficiency: each competency or folder with where it stood, and stands. */
export function Standings({ part, cut }: { readonly part: PartOf<'standings'>; readonly cut: Cut }) {
  const { table, facts } = part;
  const count = table.groups.reduce((sum, { heading, rows }) => sum + rows.length + (heading ? 1 : 0), 0);
  const isFolders = table.nameTitle === LABELS.group;
  const isPair = !isFolders && count > MOST_ROWS;
  const lines = linesOf(part);
  return (
    <div>
      <div className={css['pair']}>
        <PartTitle of={part.key} title={part.title} isContinued={cut.from > 0} />
        <p className={`${css['beside']} ${css['right']}`}>Curricular Competencies · {part.className}</p>
      </div>
      {isPair ? <Pair part={part} /> : <StandingRows part={part} lines={within(lines, cut)} cuts />}
      {facts.length > 0 && cut.to >= (isPair ? 1 : lines.length) && (
        <div className={css['under']} data-under>
          {facts.map(({ title, words }) => (
            <p key={title}>
              <b>{title}</b> {words}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

type StandingLine = StandingRow | string;

const linesOf = ({ table: { overall, groups } }: PartOf<'standings'>, hasOverall = true): readonly StandingLine[] => [
  ...(overall && hasOverall ? [overall] : []),
  ...groups.flatMap(({ heading, rows }): readonly StandingLine[] => [...(heading ? [heading] : []), ...rows]),
];

function StandingRows(props: {
  readonly part: PartOf<'standings'>;
  readonly lines: readonly StandingLine[];
  readonly cuts?: boolean;
  readonly hasHeads?: boolean;
}) {
  const { part, lines, cuts, hasHeads = true } = props;
  const { nameTitle, beforeTitle, hasChange, hasPieces } = part.table;
  const columns = 3 + Number(hasChange) + Number(hasPieces);
  return (
    <table className={css['table']}>
      {hasHeads && (
        <thead>
          <tr>
            <th>{nameTitle}</th>
            <th className={css['figure']}>{beforeTitle}</th>
            <th className={css['figure']}>{LABELS.now}</th>
            {hasChange && <th className={css['figure']}>{LABELS.change}</th>}
            {hasPieces && <th className={css['figure']}>{LABELS.pieces}</th>}
          </tr>
        </thead>
      )}
      <tbody>
        {lines.map(line =>
          typeof line === 'string' ? (
            <tr key={line} data-heading data-cut={cuts}>
              <th colSpan={columns}>{line}</th>
            </tr>
          ) : (
            <StandingLineRow key={`${line.competencyId ?? line.folderId ?? ''}`} part={part} row={line} cuts={cuts} />
          ),
        )}
      </tbody>
    </table>
  );
}

function StandingLineRow(props: {
  readonly part: PartOf<'standings'>;
  readonly row: StandingRow;
  readonly cuts?: boolean | undefined;
}) {
  const { part, row } = props;
  const id = row.competencyId ?? row.folderId;
  return (
    <tr data-cut={props.cuts} className={row.competencyId ? undefined : css['strong']}>
      <th>
        {id && <TakeOff part={part.key} row={{ id, name: row.name }} />}
        {row.name}
        {row.count && <span className={css['light']}> · {row.count}</span>}
      </th>
      <td className={css['figure']}>{row.before}</td>
      <td className={css['figure']}>{row.now}</td>
      {part.table.hasChange && <td className={css['figure']}>{row.change}</td>}
      {part.table.hasPieces && <td className={`${css['figure']} ${css['count']}`}>{row.pieces}</td>}
    </tr>
  );
}

/** Side by side, as even as whole folders can be. A table alone is cut in the middle. */
function Pair({ part }: { readonly part: PartOf<'standings'> }) {
  const { overall, groups } = part.table;
  const all = linesOf(part, false);
  const half = all.length / 2;
  const ends = groups.map((_, i) =>
    linesOf({ ...part, table: { ...part.table, groups: groups.slice(0, i + 1) } }, false),
  );
  const whole = ends.map(({ length }) => length).filter(length => length < all.length);
  const turn = whole.length
    ? whole.reduce((best, at) => (Math.abs(at - half) < Math.abs(best - half) ? at : best))
    : Math.ceil(half);
  return (
    <>
      {overall && <StandingRows part={part} lines={[overall]} hasHeads={false} />}
      <div className={css['pair']}>
        <StandingRows part={part} lines={all.slice(0, turn)} />
        <StandingRows part={part} lines={all.slice(turn)} />
      </div>
    </>
  );
}

const Row = ({ columns, children }: { readonly columns: string; readonly children: ReactNode }) => (
  <div className={`${css['row']} ${css['heads']}`} style={{ '--columns': columns }}>
    {children}
  </div>
);

export function Categories({ part: { table } }: { readonly part: PartOf<'categories'> }) {
  const columns = `minmax(0, 1fr) ${table.hasWeights ? '70px ' : ''}90px ${table.hasWeights ? 170 : 110}px`;
  return (
    <div className={css['list']}>
      <Row columns={columns}>
        <span>{LABELS.category}</span>
        {table.hasWeights && <span className={css['right']}>{LABELS.weight}</span>}
        <span className={css['right']}>{LABELS.assessments}</span>
        <span className={css['right']}>{table.gradeTitle}</span>
      </Row>
      {table.rows.map(({ id, name, weight, assessments, grade }) => (
        <div key={id} className={css['row']} style={{ '--columns': columns }}>
          <span>{name}</span>
          {table.hasWeights && <span className={css['right']}>{weight}</span>}
          <span className={css['right']}>{assessments}</span>
          <span className={css['right']}>{grade}</span>
        </div>
      ))}
    </div>
  );
}

export const CourseGrade = ({ part }: { readonly part: PartOf<'grade'> }) => (
  <p className={css['grade']}>
    <span>{part.title}</span>
    <span>{part.grade}</span>
  </p>
);
