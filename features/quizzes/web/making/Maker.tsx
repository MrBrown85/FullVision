import { useState } from 'react';
import type { QuizCompetency } from '../../../../data-api/quizMaking.ts';
import { readQuizCompetencies } from '../../../../data-api/quizMaking.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import type { Ask } from '../../../../ui/useQuestion.tsx';
import { useQuestion } from '../../../../ui/useQuestion.tsx';
import { keepMineAsk, madeHead, showingWords, takeOffAsk } from '../../model/makingWords.ts';
import { KINDS, MOST } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import type { Making } from '../../model/making.ts';
import { added, closed, isFull, passageAdded, undone } from '../../model/making.ts';
import { quizProblem } from '../../model/problems.ts';
import { Done } from '../Done.tsx';
import links from '../Links.module.css';
import { FIRST_ROW, focusSoon, rowPlace } from './focusSoon.ts';
import { KindIcon } from './KindIcon.tsx';
import { MadeList } from './MadeList.tsx';
import css from './Maker.module.css';
import { Problem } from './parts.tsx';
import { Preview } from './Preview.tsx';
import { Evidence, Settings } from './Side.tsx';
import type { Made, Maker as MakerOf } from './useMaking.ts';

/** The quiz on an assessment's form: its questions, what evidence they give, and its settings. */
export function Maker({ maker }: { readonly maker: MakerOf }) {
  const { making, opened, said } = maker;
  const { ask, box } = useQuestion();
  if (!making) return said && !opened ? <p role="status">{said}</p> : null;
  return (
    <section className={css['card']} aria-label={LABELS.quiz}>
      <Card maker={maker} making={making} ask={ask} />
      {box}
    </section>
  );
}

function Card({ maker, making, ask }: Made & { readonly ask: Ask }) {
  const [isPreview, setIsPreview] = useState(false);
  const { on, said, assessmentId } = maker;
  const competencies = useDoor(() => readQuizCompetencies(on.classId, on.competencyIds));
  const preview = () => {
    if (!isPreview) maker.update(now => ({ ...closed(now, on, assessmentId), undo: null }));
    setIsPreview(!isPreview);
  };
  // Nothing to put right shows in the preview.
  const isShown = isPreview && !making.isTried;
  return (
    <>
      <Head maker={maker} making={making} ask={ask} isPreview={isShown} onPreview={preview} />
      {said && <p role="status">{said}</p>}
      {maker.opened?.isStale && <Stale maker={maker} ask={ask} />}
      {making.isTried && <Problem>{quizProblem(making.quiz, on)}</Problem>}
      {isShown ? (
        <Preview maker={maker} making={making} />
      ) : (
        <div className={css['split']}>
          <Questions maker={maker} making={making} competencies={competencies} />
          <div className={css['side']}>
            <Evidence maker={maker} making={making} competencies={competencies} />
            <Settings maker={maker} making={making} />
          </div>
        </div>
      )}
    </>
  );
}

function Head(props: Made & { readonly ask: Ask; readonly isPreview: boolean; readonly onPreview: () => void }) {
  const { maker, making, ask, isPreview } = props;
  const { opened, takeOff } = maker;
  const sent = opened?.sent ?? 0;
  const mayTakeOff = sent === 0 && !opened?.answered.length;
  const remove = async () => {
    if (opened?.isSaved && !(await ask(takeOffAsk(making.quiz)))) return;
    takeOff();
    focusSoon('[data-student-work] button', '[data-title] input'); // Student Work takes its place
  };
  return (
    <header className={css['head']}>
      <h2>{LABELS.quiz}</h2>
      <span>{madeHead(making.quiz, sent)}</span>
      <span className={css['end']}>
        <button type="button" className={links['button']} onClick={props.onPreview}>
          <Icon name={isPreview ? 'undo' : 'eye'} />
          {isPreview ? LABELS.backToQuestions : LABELS.preview}
        </button>
        {mayTakeOff && (
          <ActionMenu
            label="More for this quiz"
            actions={[
              {
                name: LABELS.removeQuiz,
                icon: 'trash',
                isDanger: true,
                onChoose: () => void remove().catch(reportError),
              },
            ]}
          />
        )}
      </span>
    </header>
  );
}

/** Changed on another computer: nothing is saved until the teacher picks. */
function Stale({ maker, ask }: { readonly maker: MakerOf; readonly ask: Ask }) {
  const settle = (isMine: boolean) => () => {
    maker.settle(isMine);
    focusSoon(FIRST_ROW);
  };
  const keep = async () => {
    if (await ask(keepMineAsk)) settle(true)();
  };
  return (
    <div className={css['foot']}>
      <button
        type="button"
        className={links['button']}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- Save stopped here
        autoFocus
        onClick={() => void keep().catch(reportError)}
      >
        <Icon name="check" />
        {LABELS.keepMine}
      </button>
      <button type="button" className={links['button']} onClick={settle(false)}>
        <Icon name="undo" />
        {LABELS.useOther}
      </button>
    </div>
  );
}

function Questions(props: Made & { readonly competencies: readonly QuizCompetency[] }) {
  const { maker, making, competencies } = props;
  const { update } = maker;
  const { only, undo } = making;
  const showAll = () => {
    update(now => ({ ...now, only: null }));
    focusSoon(`[data-evidence="${only}"]`);
  };
  const undoLast = (key: string) => {
    update(undone);
    focusSoon(rowPlace(key), FIRST_ROW);
  };
  return (
    <div className={css['questions']} data-quiz-questions>
      {only !== null && (
        <p role="status" className={css['foot']}>
          {showingWords(only, competencies)}
          <button type="button" className={links['link']} onClick={showAll}>
            <Icon name="undo" />
            {LABELS.showAll}
          </button>
        </p>
      )}
      <MadeList {...props} />
      {undo && <Done words={undo.words} onUndo={() => undoLast(undo.key)} />}
      <AddQuestion {...props} />
    </div>
  );
}

/** Every kind, and a passage. At the most a quiz holds they are off. */
function AddQuestion({ maker, making }: Made) {
  const { on, assessmentId, update } = maker;
  const { quiz } = making;
  const change = (to: (now: Making) => Making) => () => update(now => to(closed(now, on, assessmentId)));
  return (
    <div role="group" aria-label={LABELS.addQuestion} className={css['add']}>
      <b>{LABELS.addQuestion}</b>
      {KINDS.map(({ kind, name }) => (
        <button
          key={kind}
          type="button"
          className={links['button']}
          disabled={isFull(quiz)}
          onClick={change(now => added(now, kind, on))}
        >
          <KindIcon kind={kind} />
          {name}
        </button>
      ))}
      <button
        type="button"
        className={links['button']}
        disabled={quiz.passages.length >= MOST.passages}
        onClick={change(passageAdded)}
      >
        <KindIcon kind="passage" />
        {LABELS.passage}
      </button>
    </div>
  );
}
