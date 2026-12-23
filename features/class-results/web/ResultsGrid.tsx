import type { CSSProperties } from 'react';
import type { LevelCount } from '../../../data-api/results.ts';
import type { ResultRow, ResultsBy } from '../../../data-api/resultRows.ts';
import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LevelDot } from '../../../ui/LevelBar.tsx';
import { LABELS } from '../model/labels.ts';
import { WAYS } from '../model/look.ts';
import { rowKey } from '../model/picks.ts';
import { countWords, strength } from '../model/words.ts';
import css from './ResultsGrid.module.css';
import { Section } from './Section.tsx';

interface Props {
  readonly by: ResultsBy;
  readonly rows: readonly ResultRow[];
  /** The work is marked both ways, so the teacher can choose. */
  readonly hasBoth: boolean;
  readonly picked: string | null;
  readonly onBy: (by: ResultsBy) => void;
  readonly onPick: (key: string) => void;
}

/** How many students got each level on each criterion or competency. */
export function ResultsGrid(props: Props) {
  const { by, rows } = props;
  const most = Math.max(...rows.flatMap(({ levels }) => levels.map(({ students }) => students.length)));
  const name = WAYS.find(({ id }) => id === by)?.name ?? '';
  return (
    <Section
      title={LABELS.results}
      by={
        props.hasBoth ? (
          <ChoiceMenu
            label={`${LABELS.results} ${name}`}
            choices={WAYS}
            chosen={by}
            onChoose={props.onBy}
            placement="bottom start"
            isLarge
          >
            {name}
            <Icon name="chevron" />
          </ChoiceMenu>
        ) : (
          <span className={css['by']}>{name}</span>
        )
      }
    >
      <div
        className={css['grid']}
        role="table"
        aria-label={`Results ${by === 'rubric' ? 'by rubric criterion' : 'by competency'}`}
      >
        <Heads levels={rows[0]?.levels ?? []} />
        {rows.map(row => (
          <Row key={row.id} {...props} row={row} most={most} />
        ))}
      </div>
    </Section>
  );
}

const Heads = ({ levels }: { readonly levels: readonly LevelCount[] }) => (
  <div role="row" className={css['row']}>
    <span role="columnheader" aria-label="Name" />
    {levels.map(({ level, name }) => (
      <span key={level} role="columnheader" className={css['head']} title={name}>
        <LevelDot level={level} />
        <span className={css['word']}>{name}</span>
      </span>
    ))}
    <span role="columnheader" className={css['head']} data-average>
      {LABELS.average}
    </span>
  </div>
);

function Row(props: Props & { readonly row: ResultRow; readonly most: number }) {
  const { by, row, most, picked, onPick } = props;
  return (
    <div role="row" className={css['row']}>
      <span role="rowheader" className={css['name']} title={row.name}>
        {row.name}
      </span>
      {row.levels.map(({ level, name, students }) => {
        const key = rowKey(by, row.id, level);
        const count = students.length;
        const style: CSSProperties = {
          background: `color-mix(in srgb, var(--level) ${strength(count, most)}%, var(--level-soft))`,
        };
        return (
          <span key={level} role="cell" className={css['cell']}>
            {count > 0 && (
              <button
                type="button"
                data-level={level}
                style={style}
                aria-pressed={picked === key}
                aria-label={countWords(count, name, row.name)}
                onClick={() => onPick(key)}
              >
                {count}
              </button>
            )}
          </span>
        );
      })}
      <b role="cell" className={css['average']} data-level={row.average.level}>
        {row.average.text || '—'}
      </b>
    </div>
  );
}
