import { useCalm } from '../../../data-api/useCalm.ts';
import { Segments } from '../../../ui/Segments.tsx';
import type { CompetenciesTab, CompetencyRow } from '../model/competencies.ts';
import { readCompetenciesTab, SORTS } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import { CompetencyInside } from './CompetencyInside.tsx';
import { LevelPill } from './LevelPill.tsx';
import { Scale } from './Scale.tsx';
import type { CompetencyView } from './useCompetencyView.ts';
import { useWays } from './ways.ts';

const SCALE = [1, 2, 3, 4];

/** Every competency of the class, with where the student stands in each. */
export function Competencies({ view }: { readonly view: CompetencyView }) {
  const { classId, studentId, isWhole, settingsPage } = useWays();
  const { sort, open } = view;
  const tab = useCalm(() => readCompetenciesTab(classId, studentId, sort, isWhole ? 'whole' : ''));
  return (
    <div className={css['tab']}>
      <div className={css['head']}>
        <h2 className={css['title']}>{LABELS.competencies}</h2>
        <span className={css['quiet']} aria-hidden>
          {LABELS.sort}
        </span>
        <Segments label={LABELS.sort} kind="toggles" segments={SORTS} chosen={sort} onChoose={view.onSort} />
      </div>
      {tab.isEmpty ? (
        <p className={css['foot']}>{LABELS.noCompetencies}</p>
      ) : (
        <>
          <Summary tab={tab} settings={settingsPage('grading')} />
          <div className={css['list']}>
            <Columns />
            {tab.groups.map(({ name, note, badge, rows }) => (
              <section key={name} aria-label={name || undefined}>
                {name && <Folder name={name} note={note} badge={badge} />}
                {rows.map(row => (
                  <Row key={row.id} row={row} isOpen={open.includes(row.id)} view={view} />
                ))}
              </section>
            ))}
          </div>
          <p className={css['foot']}>{LABELS.competenciesFoot}</p>
        </>
      )}
    </div>
  );
}

function Summary({ tab, settings }: { readonly tab: CompetenciesTab; readonly settings: string }) {
  return (
    <div className={css['summary']}>
      {tab.assessed && (
        <span>
          <b>{tab.assessed}</b> {tab.assessedWords}
        </span>
      )}
      {tab.picks.map(({ label, name, badge }) => (
        <span key={label}>
          <span className={css['quiet']}>{label}</span> {name} <LevelPill {...badge} />
        </span>
      ))}
      <a className={css['how']} href={settings} title={tab.method}>
        {LABELS.howLevels}
      </a>
    </div>
  );
}

const Columns = () => (
  <div className={css['columns']} aria-hidden>
    <span>{LABELS.competency}</span>
    <span className={css['numbers']}>
      {SCALE.map(level => (
        <span key={level}>{level}</span>
      ))}
    </span>
    <span>{LABELS.level}</span>
    <span className={css['since']}>{LABELS.sinceStart}</span>
    <span>{LABELS.evidence}</span>
  </div>
);

const Folder = ({ name, note, badge }: Omit<CompetenciesTab['groups'][number], 'rows'>) => (
  <h3 className={css['folder']}>
    <span>
      {name}
      {note && <small>{note}</small>}
    </span>
    {badge && <LevelPill {...badge} />}
  </h3>
);

function Row(props: { readonly row: CompetencyRow; readonly isOpen: boolean; readonly view: CompetencyView }) {
  const { row, isOpen } = props;
  const about = (
    <>
      <span className={css['name']}>
        <b>{row.name}</b>
        {row.wording && <span>{row.wording}</span>}
        {row.isOverridden && <em>{LABELS.overridden}</em>}
      </span>
      <Scale {...row.scale} />
      <span className={css['level']}>
        {row.badge.level ? <LevelPill {...row.badge} /> : <span className={css['quiet']}>{row.badge.text}</span>}
      </span>
      <span className={css['moved']} data-way={row.way} title={row.movedTip || undefined}>
        {row.moved}
      </span>
      <span className={css['evidence']}>{row.evidence}</span>
    </>
  );
  if (!row.canOpen) return <div className={css['row']}>{about}</div>;
  return (
    <div className={css['competency']} data-open={isOpen || undefined}>
      <button type="button" className={css['row']} aria-expanded={isOpen} onClick={() => props.view.onToggle(row.id)}>
        {about}
        <span className={css['arrow']} aria-hidden>
          ▶
        </span>
      </button>
      {isOpen && <CompetencyInside row={row} view={props.view} />}
    </div>
  );
}
