import type { ClassId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import type { RecentRow } from '../model/recent.ts';
import { readRecentTile } from '../model/recent.ts';
import type { Ways } from './Dashboard.tsx';
import css from './Recent.module.css';
import { useCounted } from './useCounted.ts';

/** In place of the Inbox, in a class that takes no work: its latest assessments, and the next ones due. */
export function Recent(props: { readonly classId: ClassId; readonly height: number; readonly ways: Ways }) {
  const { classId, height, ways } = props;
  const { rows, comingUp, offersSendWork } = useCounted(() => readRecentTile(classId, height), classId, height);
  return (
    <section className={css['tile']} aria-labelledby="dashboard-recent">
      <div className={css['head']}>
        <h2 id="dashboard-recent">{LABELS.recent}</h2>
        <a href={ways.assignments}>{LABELS.toAssignments}</a>
      </div>
      {rows.length ? <Rows of={rows} ways={ways} /> : <p className={css['none']}>{LABELS.noAssessments}</p>}
      {comingUp.length > 0 && (
        <div role="group" aria-label={LABELS.comingUp} className={css['coming']}>
          <h3>{LABELS.comingUp}</h3>
          <Rows of={comingUp} ways={ways} />
        </div>
      )}
      {offersSendWork && (
        <p className={css['hint']}>
          {LABELS.sendWorkHint} <a href={ways.studentPageSettings}>{LABELS.toClassSettings}</a>
        </p>
      )}
    </section>
  );
}

const Rows = ({ of, ways }: { readonly of: readonly RecentRow[]; readonly ways: Ways }) => (
  <ul>
    {of.map(({ id, title, words }) => (
      <li key={id}>
        <a href={ways.assignment(id)}>
          <span className={css['title']}>{title}</span>
          <span className={css['words']}>{words}</span>
        </a>
      </li>
    ))}
  </ul>
);
