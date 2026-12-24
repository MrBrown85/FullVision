import type { CSSProperties } from 'react';
import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { turnOff, turnOn } from '../../../data-api/reflections.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { ReflectCard } from '../model/reflect.ts';
import { notAnsweredSaid } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { ClosingDate } from './ClosingDate.tsx';
import { OwnButtons } from './OwnButtons.tsx';
import parts from './Parts.module.css';
import { QuestionViews } from './QuestionView.tsx';
import { ReadyQuestions } from './ReadyQuestions.tsx';
import css from './Reflect.module.css';
import type { TabProps } from './TabProps.ts';

declare module 'react' {
  interface CSSProperties {
    '--share'?: string;
  }
}

interface Props extends TabProps {
  readonly card: ReflectCard;
  readonly students: readonly PageStudent[];
  readonly onGrade: (grade: number) => void;
  readonly onBuild: (reflection: Reflection) => void;
  readonly onAnswers: (id: string) => void;
}

const SIDES = [
  { id: 'off', name: REFLECT_LABELS.off },
  { id: 'on', name: REFLECT_LABELS.on },
] as const;
const GRADES = [8, 9, 10, 11, 12].map(grade => ({ id: String(grade), name: `Grade ${grade}` }));

function useTurning(classId: ClassId, card: ReflectCard) {
  const { reflection } = card;
  const [isTurning, setIsTurning] = useState(false);
  const [said, setSaid] = useState('');
  const isOn = card.isOn || isTurning;
  const turn = async () => {
    if (!card.turnOn) return;
    // It shows On while it saves.
    setIsTurning(true);
    setSaid('');
    const isDone = await turnOn(classId, card.turnOn).finally(() => setIsTurning(false));
    if (!isDone) setSaid(REFLECT_LABELS.cantTurnOn);
  };
  const choose = (side: 'on' | 'off') => {
    if (side === 'on' && !isOn) turn().catch(reportError);
    if (side === 'off' && reflection && card.isOn) turnOff(classId, reflection.id);
  };
  return { isOn, isTurning, said, setSaid, choose };
}

/** One reflection: its switch, who has answered, and what can be done with it. */
export function ReflectCardView(props: Props) {
  const { of, card, onGrade } = props;
  const { reflection, title, about } = card;
  const { isOn, isTurning, said, setSaid, choose } = useTurning(of.id, card);
  return (
    <article className={css['card']} data-off={!isOn || undefined} aria-label={title}>
      <div className={parts['between']}>
        <div>
          <h3 className={css['name']}>{title}</h3>
          {!about && (
            <Picker
              label={REFLECT_LABELS.gradeForTheme}
              isSmall
              placeholder={REFLECT_LABELS.gradeForTheme}
              choices={GRADES}
              chosen=""
              onChoose={to => onGrade(Number(to))}
            />
          )}
          <p className={parts['hint']}>{[about, !isOn && REFLECT_LABELS.notSeen].filter(Boolean).join(' · ')}</p>
          {reflection?.state === 'closed' && <p className={parts['hint']}>{reflection.stateWords}</p>}
        </div>
        <Segments
          label={title}
          kind="toggles"
          segments={SIDES}
          chosen={isOn ? 'on' : 'off'}
          isOff={!card.turnOn || isTurning}
          onChoose={choose}
        />
      </div>
      {reflection && card.isOn ? (
        <WhileOn {...props} reflection={reflection} onSay={setSaid} />
      ) : (
        reflection && <WhileOff {...props} reflection={reflection} onSay={setSaid} />
      )}
      {said && (
        <p role="status" className={parts['notice']}>
          {said}
        </p>
      )}
    </article>
  );
}

interface CardProps extends Props {
  readonly reflection: Reflection;
  readonly onSay: (words: string) => void;
}

function WhileOn(props: CardProps) {
  const { of, ask, say, reflection, students, onBuild, onAnswers, onSay } = props;
  const [isShown, setIsShown] = useState(false);
  const [isDating, setIsDating] = useState(false);
  const isOwn = reflection.kind === 'custom';
  return (
    <>
      <Facts reflection={reflection} students={students} />
      <div className={parts['row']}>
        <button type="button" className={parts['main']} onClick={() => onAnswers(reflection.id)}>
          {REFLECT_LABELS.seeAnswers}
        </button>
        <button type="button" className={parts['outline']} aria-expanded={isShown} onClick={() => setIsShown(!isShown)}>
          {isShown ? REFLECT_LABELS.hideQuestions : REFLECT_LABELS.showQuestions}
        </button>
        <button
          type="button"
          className={parts['outline']}
          aria-expanded={isDating}
          onClick={() => setIsDating(!isDating)}
        >
          {reflection.closes ? REFLECT_LABELS.changeClosing : REFLECT_LABELS.setClosing}
        </button>
        {isOwn && <OwnButtons {...{ of, ask, reflection, onSay }} />}
      </div>
      {isDating && <ClosingDate {...{ of, reflection, onSay }} onClose={() => setIsDating(false)} />}
      {isShown &&
        (isOwn ? (
          <>
            <QuestionViews questions={reflection.questions} />
            <div>
              <button type="button" className={parts['outline']} onClick={() => onBuild(reflection)}>
                {REFLECT_LABELS.editQuestions}
              </button>
            </div>
          </>
        ) : (
          <ReadyQuestions {...{ of, say, reflection, onSay }} />
        ))}
    </>
  );
}

/** What students wrote can still be read, and a teacher's own still changed. */
function WhileOff({ of, ask, reflection, onBuild, onAnswers, onSay }: CardProps) {
  const isOwn = reflection.kind === 'custom';
  if (!isOwn && !reflection.hasAnswers) return null;
  return (
    <div className={parts['row']}>
      {reflection.hasAnswers && (
        <button type="button" className={parts['main']} onClick={() => onAnswers(reflection.id)}>
          {REFLECT_LABELS.seeAnswers}
        </button>
      )}
      {isOwn && (
        <>
          <button type="button" className={parts['outline']} onClick={() => onBuild(reflection)}>
            {REFLECT_LABELS.editQuestions}
          </button>
          <OwnButtons {...{ of, ask, reflection, onSay }} />
        </>
      )}
    </div>
  );
}

function Facts({ reflection, students }: Pick<CardProps, 'reflection' | 'students'>) {
  const count = reflection.answered.length;
  const share: CSSProperties = { '--share': `${students.length ? (count / students.length) * 100 : 0}%` };
  return (
    <div className={css['facts']}>
      <div>
        <span className={parts['hint']}>{REFLECT_LABELS.status}</span>
        <strong>{reflection.stateWords}</strong>
        {reflection.untilWords}
      </div>
      <div>
        <span className={parts['hint']}>{REFLECT_LABELS.answered}</span>
        <strong>
          {count} of {students.length}
        </strong>
        <span className={css['track']} style={share} aria-hidden="true">
          <span />
        </span>
      </div>
      <div>
        <span className={parts['hint']}>{REFLECT_LABELS.notAnswered}</span>
        <strong>{notAnsweredSaid(reflection, students)}</strong>
      </div>
    </div>
  );
}
