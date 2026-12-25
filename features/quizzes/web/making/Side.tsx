import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AfterDue, QuizCorrections, QuizSettings } from '../../../../data-api/quizMade.ts';
import type { QuizCompetency } from '../../../../data-api/quizMaking.ts';
import { madeDayWords } from '../../../../data-api/quizMaking.ts';
import { Field } from '../../../../ui/Field.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { SwitchRow } from '../../../../ui/SwitchRow.tsx';
import { plural } from '../../model/card.ts';
import { LABELS } from '../../model/labels.ts';
import { needsLastDay } from '../../model/problems.ts';
import {
  afterDueChoices,
  afterDueText,
  correctionsText,
  evidenceRows,
  orderText,
  showsText,
  triesText,
  withCorrections,
  withRightAndWrong,
  withRightAnswers,
} from '../../model/settings.ts';
import css from './Side.module.css';
import { Choose } from './parts.tsx';
import type { Made } from './useMaking.ts';

/** Beside the questions: how much evidence each competency has. Pressed, a row shows only its questions. */
export function Evidence({ maker, making, competencies }: Made & { readonly competencies: readonly QuizCompetency[] }) {
  const { quiz, only } = making;
  const rows = evidenceRows(quiz, maker.on, competencies);
  const points = evidenceRows({ ...quiz }, { ...maker.on, competencyIds: [] }, [])[0]?.points ?? 0;
  return (
    <section className={css['panel']} aria-label={LABELS.evidence}>
      <h3>{LABELS.evidence}</h3>
      <div className={css['heads']} aria-hidden="true">
        <span />
        <span>{LABELS.questions}</span>
        <span>{LABELS.points}</span>
      </div>
      {rows.map(({ id, name, questions, points: worth, needs }) => (
        <button
          key={id}
          type="button"
          className={css['evidence']}
          aria-pressed={only === id}
          data-evidence={id}
          aria-label={`${name}: ${plural(questions, 'question')}, ${plural(worth, 'point')}. Show only these`}
          onClick={() => maker.update(now => ({ ...now, only: now.only === id ? null : id }))}
        >
          <span>
            {name}
            {needs > 0 && <span className={css['needs']}>Needs {needs} More</span>}
          </span>
          <span>{questions}</span>
          <span>{worth}</span>
        </button>
      ))}
      <div className={css['total']}>
        <span>{LABELS.total}</span>
        <span>{quiz.questions.length}</span>
        <span>{points}</span>
      </div>
    </section>
  );
}

interface Of {
  readonly settings: QuizSettings;
  readonly onChange: (to: Partial<QuizSettings>) => void;
}

/** Quiz Settings: rows that say their setting, one open at a time. */
export function Settings({ maker, making }: Made) {
  const { settings } = making.quiz;
  const { due } = maker.on;
  const [open, setOpen] = useState('');
  const change = (to: Partial<QuizSettings>) =>
    maker.update(now => ({ ...now, quiz: { ...now.quiz, settings: { ...now.quiz.settings, ...to } } }));
  const of = { settings, onChange: change };
  const isUnset = making.isTried && needsLastDay(making.quiz, maker.on);
  const day = settings.openUntil && madeDayWords(settings.openUntil);
  const shownOn = maker.opened?.shownOn ?? '';
  const row = (id: string, name: string, value: string, body: ReactNode, must = false) => (
    <div className={css['setting']}>
      <button type="button" aria-expanded={open === id || must} onClick={() => setOpen(open === id ? '' : id)}>
        <b>{name}</b>
        <span>{value}</span>
        <Icon name="chevron" />
      </button>
      {(open === id || must) && <div className={css['body']}>{body}</div>}
    </div>
  );
  return (
    <section className={css['panel']} aria-label={LABELS.settings}>
      <h3>{LABELS.settings}</h3>
      {row('tries', LABELS.tries, triesText(settings), <Tries {...of} />)}
      {row('order', LABELS.questionOrder, orderText(settings), <Order {...of} />)}
      {row('shown', LABELS.shownOnReturn, showsText(settings), <Shown {...of} />)}
      {row('fixes', LABELS.corrections, correctionsText(settings, shownOn), <Corrections {...of} shownOn={shownOn} />)}
      {due ? (
        row(
          'after',
          LABELS.afterDue,
          afterDueText(settings, due, day),
          <After {...of} day={day} isUnset={isUnset} />,
          isUnset,
        )
      ) : (
        <p className={css['still']}>
          <b>{LABELS.afterDue}</b>
          <span>{afterDueText(settings, due, day)}</span>
        </p>
      )}
    </section>
  );
}

function Tries({ settings, onChange }: Of) {
  return (
    <>
      <Choose
        label={LABELS.tries}
        isAlone
        choices={[
          { id: '1', name: LABELS.one },
          { id: '2', name: LABELS.two },
          { id: '0', name: LABELS.unlimited },
        ]}
        chosen={String(settings.tries)}
        onChoose={id => onChange({ tries: Number(id) })}
      />
      {settings.tries !== 1 && (
        <Choose
          label={LABELS.tryCounted}
          choices={[
            { id: 'best', name: LABELS.best },
            { id: 'latest', name: LABELS.latest },
          ]}
          chosen={settings.counts}
          onChoose={counts => onChange({ counts })}
        />
      )}
    </>
  );
}

const Order = ({ settings, onChange }: Of) => (
  <>
    <SwitchRow
      label={LABELS.shuffleQuestions}
      isOn={settings.shufflesQuestions}
      onChange={shufflesQuestions => onChange({ shufflesQuestions })}
    />
    <SwitchRow
      label={LABELS.shuffleChoices}
      isOn={settings.shufflesChoices}
      onChange={shufflesChoices => onChange({ shufflesChoices })}
    />
  </>
);

const Shown = ({ settings, onChange }: Of) => (
  <>
    <p className={css['fixed']}>
      <span>{LABELS.grade}</span>
      <span>{LABELS.always}</span>
    </p>
    <SwitchRow
      label={LABELS.totalPoints}
      isOn={settings.showsTotal}
      onChange={showsTotal => onChange({ showsTotal })}
    />
    <SwitchRow
      label={LABELS.rightAndWrong}
      isOn={settings.shows !== 'grade'}
      onChange={isOn => onChange(withRightAndWrong(settings, isOn))}
    />
    <SwitchRow
      label={LABELS.rightAnswers}
      isOn={settings.shows === 'answers'}
      onChange={isOn => onChange(withRightAnswers(settings, isOn))}
    />
  </>
);

const BACKS: readonly { readonly id: QuizCorrections; readonly name: string }[] = [
  { id: 'nothing', name: LABELS.none },
  { id: 'half', name: LABELS.half },
  { id: 'all', name: LABELS.all },
];

const Corrections = ({ settings, onChange, shownOn }: Of & { readonly shownOn: string }) => (
  <>
    <SwitchRow
      label={LABELS.allowCorrections}
      isOn={settings.corrections !== null}
      onChange={isOn => onChange(withCorrections(settings, isOn))}
    />
    {settings.corrections && (
      <Choose
        label={LABELS.pointsBack}
        choices={BACKS}
        chosen={settings.corrections}
        onChoose={corrections => onChange({ corrections })}
      />
    )}
    {shownOn && (
      <p className={css['fixed']}>
        <span>{LABELS.answersShown}</span>
        <span>{madeDayWords(shownOn)}</span>
      </p>
    )}
  </>
);

function After({ settings, onChange, day, isUnset }: Of & { readonly day: string; readonly isUnset: boolean }) {
  const pick = (afterDue: AfterDue) => onChange({ afterDue });
  return (
    <fieldset className={css['after']}>
      <legend className={css['heard']}>{LABELS.afterDue}</legend>
      {afterDueChoices(settings, day).map(({ id, name }) => (
        <label key={id}>
          <input type="radio" name="quiz-after-due" checked={settings.afterDue === id} onChange={() => pick(id)} />
          {name}
        </label>
      ))}
      {settings.afterDue === 'until' && (
        <Field
          label={LABELS.lastDay}
          type="date"
          text={settings.openUntil}
          problem={isUnset ? 'Choose the last day it stays open.' : undefined}
          onType={openUntil => onChange({ openUntil })}
        />
      )}
    </fieldset>
  );
}
