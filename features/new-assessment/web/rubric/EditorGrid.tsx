import { useEffect, useRef } from 'react';
import type { RubricLevel } from '../../../../data-api/rubricLevels.ts';
import { levelsOf, MOST_LEVELS, NEW_LEVEL, withLevel } from '../../../../data-api/rubricLevels.ts';
import { LABELS } from '../../model/labels.ts';
import { EditorCell } from './EditorCell.tsx';
import css from './Editor.module.css';
import { useEditing } from './editing.ts';
import grid from './Grid.module.css';
import { LevelHead } from './LevelHead.tsx';
import { OverallRow } from './Comments.tsx';
import { RowHead } from './RowHead.tsx';

/** The rubric as a grid to type in. */
export function EditorGrid() {
  const { classId, rubric } = useEditing();
  const levels = levelsOf(classId, rubric);
  const isSingle = rubric.style === 'single_point';
  const canAdd = !isSingle && levels.length < MOST_LEVELS;
  const table = useRef<HTMLTableElement>(null);
  useNewPart(table, rubric.rows.length, levels.length);
  return (
    <div className={css['scroll']}>
      <table ref={table} className={`${grid['grid']} ${css['grid']}`}>
        <Heads levels={levels} canAdd={canAdd} />
        <tbody>
          {rubric.rows.map((row, at) => (
            <tr key={row.id}>
              <RowHead row={row} at={at} />
              {levels.map(level => (
                <EditorCell key={level.k} row={row} level={level} />
              ))}
              {canAdd && <td aria-hidden="true" />}
            </tr>
          ))}
          <OverallRow span={levels.length + (canAdd ? 1 : 0)} />
        </tbody>
      </table>
    </div>
  );
}

function Heads({ levels, canAdd }: { readonly levels: readonly RubricLevel[]; readonly canAdd: boolean }) {
  const { classId, rubric, change } = useEditing();
  return (
    <thead>
      <tr>
        <th scope="col" className={grid['corner']}>
          {LABELS.criterion}
        </th>
        {levels.map(level =>
          rubric.style === 'single_point' ? (
            <th key={level.k} scope="col" className={grid['level']} data-tone={level.tone}>
              <span>{LABELS.proficientStandard}</span>
            </th>
          ) : (
            <LevelHead key={level.k} level={level} />
          ),
        )}
        {canAdd && (
          <th className={css['addLevel']}>
            <button
              type="button"
              title={LABELS.addLevel}
              aria-label={LABELS.addLevel}
              onClick={() => change(now => withLevel(classId, now, null))}
            >
              +
            </button>
          </th>
        )}
      </tr>
    </thead>
  );
}

/** A row or a level just added has the keyboard, with its name chosen to type over. */
function useNewPart(table: React.RefObject<HTMLTableElement | null>, rows: number, levels: number): void {
  const had = useRef({ rows, levels });
  useEffect(() => {
    const was = had.current;
    had.current = { rows, levels };
    const names = [...(table.current?.querySelectorAll<HTMLTextAreaElement>('[data-row-name]') ?? [])];
    const heads = [...(table.current?.querySelectorAll<HTMLInputElement>('[data-level-name]') ?? [])];
    const made = levels > was.levels ? heads.find(({ value }) => value === NEW_LEVEL) : rows > was.rows && names.at(-1);
    if (!made) return;
    made.focus();
    made.select();
  }, [table, rows, levels]);
}
