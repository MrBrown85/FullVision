import { useDoor } from '../../../data-api/useDoor.ts';
import { Segments } from '../../../ui/Segments.tsx';
import type { GradesTab } from '../model/grades.ts';
import { GROUPINGS, readGradesTab } from '../model/grades.ts';
import { LABELS } from '../model/labels.ts';
import { PIECE_FILTERS } from '../model/pieces.ts';
import css from './Grades.module.css';
import { LevelPill } from './LevelPill.tsx';
import { PieceRow } from './PieceRow.tsx';
import { RubricTable } from './RubricTable.tsx';
import { ShowChips } from './ShowChips.tsx';
import type { GradesView } from './useGradesView.ts';
import { useWays } from './ways.ts';

/** How the student's grade is made up, and every piece of work in it. */
export function Grades({ view }: { readonly view: GradesView }) {
  const { classId, studentId, isWhole, gradebookPage } = useWays();
  const { by, filter, withClass } = view;
  const tab = useDoor(() =>
    readGradesTab(classId, studentId, by, filter, withClass ? 'class' : '', isWhole ? 'whole' : ''),
  );
  return (
    <div className={css['tab']}>
      <div className={css['head']}>
        <h2>{LABELS.grades}</h2>
        <a href={gradebookPage}>{LABELS.openInGradebook}</a>
      </div>
      <CourseGrade tab={tab} />
      <Controls tab={tab} view={view} />
      {tab.groups.map(group => (
        <Group key={group.id} group={group} view={view} />
      ))}
      {tab.rubrics.map(table => (
        <RubricTable key={table.id} table={table} />
      ))}
      {tab.empty && <p className={css['none']}>{tab.empty}</p>}
      <p className={css['foot']}>{LABELS.gradesFoot}</p>
    </div>
  );
}

const Group = ({ group, view }: { readonly group: GradesTab['groups'][number]; readonly view: GradesView }) => (
  <section className={css['group']} aria-label={group.name}>
    <header className={css['groupHead']}>
      <div>
        <h3>{group.name}</h3>
        <p>
          {group.about}
          {group.missing && (
            <>
              {' · '}
              <span className={css['missing']}>{group.missing}</span>
            </>
          )}
        </p>
      </div>
      {group.classGrade && <span className={css['class']}>{group.classGrade}</span>}
      {group.grade && <LevelPill {...group.grade} />}
    </header>
    {group.rows.map(piece => (
      <PieceRow key={piece.id} piece={piece} isOpen={view.open === piece.id} onToggle={() => view.onToggle(piece.id)} />
    ))}
    {!group.rows.length && <p className={css['none']}>{LABELS.nothingPasses}</p>}
  </section>
);

/** The grade, and a bar with a part for each category, as wide as its weight and filled to its grade. */
const CourseGrade = ({ tab }: { readonly tab: GradesTab }) => (
  <div className={css['course']}>
    <div className={css['now']}>
      <span className={css['label']}>{LABELS.courseGrade}</span>
      <LevelPill {...tab.grade} />
    </div>
    {tab.parts.length > 0 && (
      <div className={css['bar']} role="img" aria-label={tab.said}>
        {tab.parts.map(({ id, name, text, level, weight, share, fill }) => (
          <div key={id} style={{ flexGrow: weight }}>
            <div className={css['track']} data-level={level}>
              <span style={{ width: `${fill}%` }} />
            </div>
            <div className={css['part']}>
              <span>{name}</span>
              <b>{text}</b>
            </div>
            <small>{share}</small>
          </div>
        ))}
      </div>
    )}
  </div>
);

const Controls = ({ tab, view }: { readonly tab: GradesTab; readonly view: GradesView }) => (
  <div className={css['controls']}>
    <span className={css['label']} aria-hidden>
      {LABELS.groupBy}
    </span>
    <Segments label={LABELS.groupBy} kind="toggles" segments={GROUPINGS} chosen={view.by} onChoose={view.onBy} />
    <ShowChips
      chips={PIECE_FILTERS.map(chip => ({ ...chip, count: tab.counts[chip.id] }))}
      chosen={view.filter}
      onChoose={view.onFilter}
    />
    {/* A month has no grade, and a rubric's table has none of the class's. */}
    {view.by !== 'rubric' && view.by !== 'date' && (
      <label className={css['average']}>
        <input type="checkbox" checked={view.withClass} onChange={event => view.onWithClass(event.target.checked)} />
        {LABELS.showClassAverage}
      </label>
    )}
  </div>
);
