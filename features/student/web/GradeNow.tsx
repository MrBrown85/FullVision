import { useState } from 'react';
import type { AssessmentId, CompetencyId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import type { Overview } from '../model/overview.ts';
import css from './GradeNow.module.css';
import { LevelPill } from './LevelPill.tsx';
import { OverYear } from './OverYear.tsx';
import type { Pointed } from './useOverviewView.ts';
import { YourCompetencies } from './YourCompetencies.tsx';

/** The grade with its line over the year, what is missing, and the competencies under them. Pointing at a part of one
 * lights what goes with it in the other. */
export function GradeNow(props: {
  readonly overview: Overview;
  readonly picked: CompetencyId | null;
  readonly onMissing: () => void;
  readonly onPiece: (id: AssessmentId) => void;
  readonly onCompetency: (id: CompetencyId) => void;
  readonly onAll: () => void;
}) {
  const { overview } = props;
  const { chart, competencies, missing } = overview;
  const [pointed, setPointed] = useState<Pointed | null>(null);
  return (
    <>
      <div className={css['top']}>
        <section className={css['grade']}>
          <div className={css['figures']}>
            <Now now={overview.now} />
            <Ahead overview={overview} />
          </div>
          <OverYear
            chart={chart}
            competencies={competencies}
            pointed={pointed}
            onPoint={setPointed}
            onPiece={props.onPiece}
          />
        </section>
        <Missing missing={missing} onShow={props.onMissing} />
      </div>
      {competencies && (
        <YourCompetencies
          competencies={competencies}
          chart={chart}
          picked={props.picked}
          pointed={pointed}
          onPoint={setPointed}
          onPick={props.onCompetency}
          onAll={props.onAll}
        />
      )}
    </>
  );
}

const Now = ({ now }: Pick<Overview, 'now'>) => (
  <div>
    <h3 className={css['label']}>{LABELS.yourGradeNow}</h3>
    <p className={css['big']} data-level={now.level}>
      {now.big && <b>{now.big}</b>} <span>{now.beside}</span>
    </p>
    {now.pill && <LevelPill {...now.pill} />}
  </div>
);

/** Where the grade goes with the missing work in, or that it is too soon to say. */
function Ahead({ overview: { withAll, tooFew } }: { readonly overview: Overview }) {
  if (withAll) {
    return (
      <div className={css['ahead']}>
        <h3 className={css['label']}>{LABELS.ifHandedIn}</h3>
        <p className={css['big']}>
          {withAll.big && <b>{withAll.big}</b>} <span>{withAll.beside}</span>
        </p>
        <p className={css['note']}>
          {withAll.change && <b>{withAll.change}</b>} {withAll.note}
        </p>
      </div>
    );
  }
  return (
    tooFew && (
      <div className={css['ahead']}>
        <h3 className={css['label']}>{LABELS.whereHeaded}</h3>
        <p className={css['lede']}>{LABELS.handInMore}</p>
        <p className={css['note']}>{tooFew}</p>
      </div>
    )
  );
}

/** With work missing it is a button, which shows that work. */
function Missing({ missing, onShow }: { readonly missing: Overview['missing']; readonly onShow: () => void }) {
  const { count, cost, countsAs, handedIn } = missing;
  const about = (
    <>
      <span className={css['label']}>{LABELS.missing}</span>
      <b className={css['count']}>{count}</b>
      {cost && <b className={css['cost']}>{cost}</b>}
      {countsAs && <span>{countsAs}</span>}
      <span>{handedIn}</span>
    </>
  );
  if (!count) return <div className={css['missing']}>{about}</div>;
  return (
    <button type="button" className={css['missing']} data-some onClick={onShow}>
      {about}
      <span className={css['go']}>{LABELS.showMissing}</span>
    </button>
  );
}
