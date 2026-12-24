import type { GraderRevision } from '../model/revision.ts';
import { LABELS } from '../model/labels.ts';
import css from './RevisionCard.module.css';

/** Another try that has come in: what was asked, the student's note, and once it is graded, Before and After. */
export function RevisionCard({ revision }: { readonly revision: GraderRevision }) {
  const { title, asked, noteBy, note, rows, result } = revision;
  return (
    <section className={css['card']} aria-label={title}>
      <h3 className={css['title']}>{title}</h3>
      {asked && <Said by={LABELS.youAsked} words={asked} />}
      {note && <Said by={noteBy} words={note} />}
      {result && (
        <div>
          <h4 className={css['title']}>{LABELS.beforeAfter}</h4>
          <dl className={css['rows']}>
            {rows.map(({ name, before, after }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{before}</dd>
                <dd className={css['after']}>{after}</dd>
              </div>
            ))}
            <div className={css['result']}>
              <dt>{LABELS.result}</dt>
              <dd>{result.before}</dd>
              <dd className={css['after']}>
                {result.after}
                {result.isDraft && <span className={css['draft']}>{LABELS.draft}</span>}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}

const Said = ({ by, words }: { readonly by: string; readonly words: string }) => (
  <div>
    <p className={css['by']}>{by}</p>
    <p className={css['words']}>{words}</p>
  </div>
);
