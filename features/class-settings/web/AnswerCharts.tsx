import { use, useState } from 'react';
import type { Bar, Counted, Said } from '../model/answers.ts';
import { shade } from '../model/answers.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { Name, Names, People } from './AnswerNames.tsx';
import parts from './Parts.module.css';
import css from './SeeAnswers.module.css';

declare module 'react' {
  interface CSSProperties {
    '--shade'?: number;
  }
}

const studentsSaid = (count: number) => `${count} ${count === 1 ? 'student' : 'students'}`;

/** Who is behind the bar or number pressed. */
const Who = ({ bar, name = bar.name }: { readonly bar: Bar; readonly name?: string }) => (
  <p role="status">
    <strong>
      {name} ({bar.students.length}):
    </strong>{' '}
    {bar.students.length ? <Names ids={bar.students} /> : REFLECT_LABELS.noOne}
  </p>
);

/** A bar for each, its number beside it. A press says who. */
export function Bars({ bars }: { readonly bars: readonly Bar[] }) {
  const { open } = use(People);
  const [picked, setPicked] = useState<number | null>(null);
  const most = Math.max(1, ...bars.map(({ students }) => students.length));
  const shown = picked === null ? undefined : bars[picked];
  return (
    <div>
      {bars.map(({ name, students: { length } }, at) => (
        <button
          key={name}
          type="button"
          className={css['bar']}
          disabled={!open}
          aria-expanded={picked === at}
          aria-label={`${name}: ${studentsSaid(length)}`}
          onClick={() => setPicked(picked === at ? null : at)}
        >
          <span>{name}</span>
          <span className={css['track']} style={{ '--share': `${(length / most) * 100}%` }}>
            <span />
          </span>
          <span>{length}</span>
        </button>
      ))}
      {shown ? <Who bar={shown} /> : open && <p className={parts['hint']}>{REFLECT_LABELS.pressBar}</p>}
    </div>
  );
}

/** The class's own order, with who put each first. */
export function Order({ items }: { readonly items: readonly Bar[] }) {
  const { open } = use(People);
  const [picked, setPicked] = useState('');
  const shown = items.find(({ name }) => name === picked);
  return (
    <div>
      <ol>
        {items.map(({ name, students: { length } }) => (
          <li key={name}>
            {name}{' '}
            {open && length > 0 ? (
              <button
                type="button"
                className={parts['link']}
                aria-expanded={picked === name}
                aria-label={`${name}, first for ${studentsSaid(length)}`}
                onClick={() => setPicked(picked === name ? '' : name)}
              >
                first for {length}
              </button>
            ) : (
              <span className={parts['hint']}>first for {length}</span>
            )}
          </li>
        ))}
      </ol>
      {shown && <Who bar={shown} name={`${shown.name} first`} />}
      <p className={parts['hint']}>{REFLECT_LABELS.aboutOrder}</p>
    </div>
  );
}

const Columns = ({ names }: { readonly names: readonly string[] }) => (
  <thead>
    <tr>
      <td aria-hidden="true" />
      {names.map(name => (
        <th key={name} scope="col">
          {name}
        </th>
      ))}
    </tr>
  </thead>
);

/** How many chose each column for each statement. */
export function Grid({ columns, rows, most }: Extract<Counted, { kind: 'grid' }>) {
  const { open } = use(People);
  const [picked, setPicked] = useState('');
  const cells = rows.flatMap(({ statement, cells: of }) =>
    of.map(cell => ({ cell, name: `${statement}: ${cell.name}` })),
  );
  const shown = cells.find(({ name }) => name === picked);
  return (
    <div>
      <table className={css['grid']}>
        <Columns names={columns} />
        <tbody>
          {rows.map(({ statement, cells: of }) => (
            <tr key={statement}>
              <th scope="row">{statement}</th>
              {of.map(({ name, students: { length } }) => {
                const [key, dark] = [`${statement}: ${name}`, shade(length, most)];
                return (
                  <td key={name}>
                    <button
                      type="button"
                      className={css['cell']}
                      style={{ '--shade': dark }}
                      data-dark={dark > 4 || undefined}
                      disabled={!open}
                      aria-expanded={picked === key}
                      aria-label={`${statement}, ${name}: ${studentsSaid(length)}`}
                      onClick={() => setPicked(picked === key ? '' : key)}
                    >
                      {length}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {shown && <Who bar={shown.cell} name={shown.name} />}
      {open && <p className={parts['hint']}>{REFLECT_LABELS.aboutGrid}</p>}
    </div>
  );
}

const SHOWN = 3;

/** What students wrote, the three newest first. On paper, all of it. */
export function SaidList({ said }: { readonly said: readonly Said[] }) {
  const { open } = use(People);
  const [isAll, setIsAll] = useState(false);
  const shown = isAll || !open ? said : said.slice(0, SHOWN);
  return (
    <>
      {shown.map(({ studentId, words }) => (
        <div key={studentId} className={css['said']}>
          <Name id={studentId} />
          <span>{words}</span>
        </div>
      ))}
      {open && said.length > SHOWN && (
        <div>
          <button type="button" className={parts['link']} aria-expanded={isAll} onClick={() => setIsAll(!isAll)}>
            {isAll ? REFLECT_LABELS.showFewer : `See All ${said.length}`}
          </button>
        </div>
      )}
    </>
  );
}
