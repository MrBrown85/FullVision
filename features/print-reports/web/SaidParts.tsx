import type { PartOf } from '../model/report.ts';
import { HABIT_SCALE } from '../model/said.ts';
import { PartTitle, TakeOff } from './Handles.tsx';
import css from './Parts.module.css';
import type { Cut } from './pieces.ts';
import { within } from './pieces.ts';
import { StudentPageCode } from './StudentPageCode.tsx';

const ADDRESS = 'fullvision.ca/s';

export function LetterheadPart({ part: { letterhead } }: { readonly part: PartOf<'letterhead'> }) {
  const { title, name, details, hasStudentPageCode } = letterhead;
  const facts = (
    <dl className={css['details']}>
      {details.map(({ label, value }) => [<dt key={label}>{label}</dt>, <dd key={value}>{value}</dd>])}
    </dl>
  );
  return (
    <header className={`${css['letterhead']} ${hasStudentPageCode ? css['withCode'] : ''}`}>
      <div className={css['main']}>
        <p className={css['class']}>{title}</p>
        <h1 className={css['name']}>{name}</h1>
        {hasStudentPageCode && facts}
      </div>
      {hasStudentPageCode ? (
        <div className={css['codeBeside']}>
          <p>
            <b>Student Page</b>
            <br />
            {ADDRESS}
          </p>
          <StudentPageCode />
        </div>
      ) : (
        facts
      )}
    </header>
  );
}

/** The grey bar's four steps, in percents of black. */
const STEPS = [30, 48, 70, 100];

export const Legend = ({ part }: { readonly part: PartOf<'legend'> }) => (
  <div>
    <div className={css['ruled']}>
      <PartTitle of={part.key} title={part.title} />
    </div>
    <div className={css['levels']}>
      {part.levels.map(({ level, key, meaning }, i) => (
        <div key={level} className={css['level']}>
          <div className={css['step']} style={{ '--step': STEPS[i] }} />
          <h3>{level}</h3>
          <p>
            <b>{key}</b> {meaning}
          </p>
        </div>
      ))}
    </div>
  </div>
);

export function Comment({ part, cut }: { readonly part: PartOf<'comment'>; readonly cut: Cut }) {
  return (
    <div data-comment>
      <div className={css['ruled']}>
        <PartTitle of={part.key} title={part.title} isContinued={cut.from > 0} />
      </div>
      {part.paragraphs.length ? (
        <div className={css['said']}>
          {within(part.paragraphs, cut).map(({ words, isBullet }, i) => (
            <p key={i} className={isBullet ? css['bullet'] : undefined} data-cut>
              {words.map(({ text, isBold, isItalic, isUnderlined }, at) => (
                <span
                  key={at}
                  style={{
                    fontWeight: isBold ? 700 : undefined,
                    fontStyle: isItalic ? 'italic' : undefined,
                    textDecoration: isUnderlined ? 'underline' : undefined,
                  }}
                >
                  {text}
                </span>
              ))}
            </p>
          ))}
        </div>
      ) : (
        <WritingLines count={part.lines} />
      )}
    </div>
  );
}

/** Real lines, so they print with the browser's Background Graphics off. */
export const WritingLines = ({ count }: { readonly count: number }) =>
  Array.from({ length: count }, (_, i) => <div key={i} className={css['line']} />);

export const Attendance = ({ part }: { readonly part: PartOf<'attendance'> }) => (
  <div className={css['strip']}>
    <PartTitle of={part.key} title={part.title} />
    {part.attendance.counts.map(({ name, count }) => (
      <span key={name}>
        <span className={css['light']}>{name}</span> <b>{count}</b>
      </span>
    ))}
    <span className={css['beside']}>{part.attendance.when}</span>
  </div>
);

export const Steps = ({ part }: { readonly part: PartOf<'steps'> }) => (
  <div>
    <div className={css['ruled']}>
      <PartTitle of={part.key} title={part.title} />
    </div>
    <dl className={css['steps']}>
      {part.steps.map(({ name, words, note }) => [
        <dt key={name}>{name}</dt>,
        <dd key={`${name} ${words}`}>
          {words}
          {note && <span className={css['note']}>{note}</span>}
        </dd>,
      ])}
    </dl>
  </div>
);

export function ProgressPart({ part }: { readonly part: PartOf<'progress'> }) {
  const { why, facts, scores } = part.progress;
  return (
    <div>
      <div className={css['ruled']}>
        <PartTitle of={part.key} title={part.title} />
        <span className={css['beside']}>{why}</span>
      </div>
      <div className={css['progress']}>
        {facts.length > 0 && (
          <dl className={css['facts']}>
            {facts.map(({ name, words, note }) => [
              <dt key={name}>{name}</dt>,
              <dd key={`${name} ${words}`}>
                {note ? <b>{words}</b> : words}
                {note && <span className={css['light']}> {note}</span>}
              </dd>,
            ])}
          </dl>
        )}
        {scores.length > 0 && (
          <div className={css['scores']}>
            <div className={`${css['row']} ${css['heads']}`}>
              <span>Date</span>
              <span>Every score this term</span>
              <span className={css['right']}>Score</span>
            </div>
            {scores.map(({ day, title, mark }, i) => (
              <div key={i} className={css['row']}>
                <span>{day}</span>
                <span>{title}</span>
                <span className={css['right']}>{mark}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OwnWordsPart({ part }: { readonly part: PartOf<'own words'> }) {
  const { from, core, goal } = part.words;
  return (
    <div>
      <div className={css['ruled']}>
        <PartTitle of={part.key} title={part.title} />
        <span className={css['beside']}>{from}</span>
      </div>
      <div className={css['own']}>
        <div>
          {core.map(({ name, words }) => (
            <p key={name}>
              <span className={css['beside']}>{name}</span>
              <br />
              {words}
            </p>
          ))}
        </div>
        {goal.length > 0 && (
          <div>
            {goal.map(({ name, words, isStrong }) => (
              <p key={name}>
                <span className={css['beside']}>{name}</span>
                <br />
                {isStrong ? <b>{words}</b> : words}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const Circles = () =>
  HABIT_SCALE.map(word => (
    <td key={word} className={css['circle']}>
      <i role="img" aria-label={word} />
    </td>
  ));

/** What the four words mean, for a family reading them for the first time. */
const Key = () => (
  <p className={css['under']} data-under>
    <b>Consistently</b> almost always, without reminders · <b>Usually</b> most of the time · <b>Sometimes</b> now and
    then, often with a reminder · <b>Rarely</b> seldom so far
  </p>
);

const HabitHeads = ({ called, hasCircles }: { readonly called: string; readonly hasCircles: boolean }) => (
  <thead>
    {hasCircles && (
      <tr>
        {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- a table's empty corner, not a control */}
        <td colSpan={2} className={css['plain']} />
        <th colSpan={HABIT_SCALE.length} className={`${css['plain']} ${css['circle']}`}>
          {called}’s Own Rating
        </th>
      </tr>
    )}
    <tr>
      <th>Work Habit</th>
      <th className={css['rating']}>Teacher</th>
      {hasCircles &&
        HABIT_SCALE.map(word => (
          <th key={word} className={css['circle']}>
            {word}
          </th>
        ))}
    </tr>
  </thead>
);

export function Habits({ part, cut }: { readonly part: PartOf<'habits'>; readonly cut: Cut }) {
  const { table, called } = part;
  const { rows, hasCircles } = table;
  const ask = hasCircles ? ` ${called}: fill in one circle per row for how often you think you do it.` : '';
  return (
    <div>
      <div className={css['pair']}>
        <PartTitle of={part.key} title={part.title} isContinued={cut.from > 0} />
        <p className={`${css['beside']} ${css['right']}`}>From my observation in class</p>
      </div>
      <p className={css['intro']}>
        How often {called} showed each habit this term.{ask}
      </p>
      <table className={`${css['table']} ${css['form']}`}>
        <HabitHeads called={called} hasCircles={hasCircles} />
        <tbody>
          {within(rows, cut).map(({ key, name, about, rating }) => (
            <tr key={key} data-cut>
              <th>
                <TakeOff part={part.key} row={{ id: key, name }} />
                {name}
                {about && <span className={css['about']}>{about}</span>}
              </th>
              <td className={css['rating']}>{rating}</td>
              {hasCircles && <Circles />}
            </tr>
          ))}
        </tbody>
      </table>
      {table.hasKey && cut.to >= rows.length && <Key />}
    </div>
  );
}

export const OwnText = ({ part, cut }: { readonly part: PartOf<'text'>; readonly cut: Cut }) => (
  <div>
    {part.title && (
      <div className={css['ruled']}>
        <PartTitle of={part.key} title={part.title} isContinued={cut.from > 0} />
      </div>
    )}
    <div className={css['steps']} style={{ display: 'block' }}>
      {within(part.lines, cut).map((line, i) => (
        <p key={i} data-cut>
          {line || ' '}
        </p>
      ))}
    </div>
  </div>
);

export const SignIn = ({ part }: { readonly part: PartOf<'student page'> }) => (
  <div>
    <div className={css['ruled']}>
      <PartTitle of={part.key} title={part.title} />
    </div>
    <div className={css['signIn']}>
      <StudentPageCode />
      <ol>
        <li>
          Scan this code with a phone camera, or go to <b>{ADDRESS}</b>.
        </li>
        <li>Scan or type the code on your Student Card.</li>
        <li>
          {part.hasSignInFacts
            ? 'Enter your birthday or your student number.'
            : 'Enter the password on your Student Card.'}
        </li>
      </ol>
      <div className={css['card']}>
        <p>
          <b>Student Card</b>
        </p>
        {part.until && <p>Works until {part.until}</p>}
        <p>Lost your card? Ask your teacher for a new one.</p>
      </div>
    </div>
  </div>
);
