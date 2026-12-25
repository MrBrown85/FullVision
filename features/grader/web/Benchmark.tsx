import { numberLeft } from '../model/act.ts';
import type { GraderBenchmark } from '../model/benchmark.ts';
import type { GraderShown } from '../model/grader.ts';
import css from './Benchmark.module.css';
import type { Grading } from './useGrader.ts';

/** A reading benchmark's two measures, in the window that is open. */
export function Benchmark(props: {
  readonly grading: Grading;
  readonly shown: GraderShown;
  readonly benchmark: GraderBenchmark;
}) {
  const { shown, benchmark } = props;
  const { window, measures } = benchmark;
  return (
    <div className={css['measures']}>
      {measures.map(({ name, hint, boxes, figures }) => (
        <section key={name} aria-label={name} className={css['measure']}>
          <h3 className={css['name']}>{name}</h3>
          <p className={css['hint']}>{hint}</p>
          <div className={css['numbers']}>
            {boxes.map(({ field, label, spoken, text }) => (
              <label key={field} className={css['number']}>
                {label}
                <input
                  {...props.grading.typed.boxOf(
                    `${window} ${field}`,
                    text,
                    props.grading.saveTo((cell, typed) => numberLeft(cell, window, field, typed)),
                  )}
                  className={css['box']}
                  data-keys="number"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={spoken}
                  disabled={shown.isLocked}
                />
              </label>
            ))}
            <Figures figures={figures} />
          </div>
        </section>
      ))}
    </div>
  );
}

/** What the numbers come to: "Accuracy 97%", "Level Core". */
export const Figures = ({ figures }: { readonly figures: GraderBenchmark['foot'] }) => (
  <dl className={css['figures']}>
    {figures.map(({ label, text, level }) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd data-level={level}>{text}</dd>
      </div>
    ))}
  </dl>
);
