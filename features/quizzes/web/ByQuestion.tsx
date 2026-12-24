import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { QuizQuestion } from '../../../data-api/quizQuestions.ts';
import { readQuizQuestions, readRowPoints, setForEveryone, undoRowPoints } from '../../../data-api/quizQuestions.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { focusPlace } from '../../../ui/focusPlace.ts';
import { dropAsk, fullPointsAsk } from '../model/asks.ts';
import { LABELS } from '../model/labels.ts';
import { mostPickedWords, onceWords, questionFigure, rightWords, rowPointsWords } from '../model/questions.ts';
import { AnswerRow } from './AnswerRow.tsx';
import css from './ByQuestion.module.css';
import { Done } from './Done.tsx';
import links from './Links.module.css';
import { OnceRow } from './OnceRow.tsx';
import { Picture } from './Picture.tsx';
import { PickRows } from './PickRows.tsx';
import page from './QuizCard.module.css';
import { useGlide } from './useGlide.ts';
import type { Grading } from './useGrading.ts';

/** Every question on one page, each with its answers folded into rows. Down the left, the way to each. */
export function ByQuestion({ grading, asked }: { readonly grading: Grading; readonly asked: string | undefined }) {
  const { classId, assessmentId, go } = grading;
  const questions = useDoor(() => readQuizQuestions(classId, assessmentId));
  const { column, seen, goTo, onScroll } = useColumn(asked);
  const at = Math.max(
    0,
    questions.findIndex(({ id }) => id === (seen ?? asked)),
  );
  const open = (id: string) => {
    goTo(id);
    go({ view: 'question', question: id });
  };
  const step = (id: string) => {
    open(id);
    focusPlace(headingOf(column.current, id)); // the button pressed is out of sight now
  };
  return (
    <div className={page['split']}>
      <PickRows
        label={LABELS.questions}
        rows={questions.map(each => ({
          id: each.id,
          name: (
            <>
              <b className={css['number']}>Question {each.number}</b>
              <span className={css['prompt']}>{each.prompt}</span>
            </>
          ),
          figure: questionFigure(each),
        }))}
        open={questions[at]?.id}
        onOpen={open}
      />
      <div ref={column} className={links['panel']} data-column onScroll={onScroll}>
        {questions.map((question, place) => (
          <Panel
            key={question.id}
            grading={grading}
            question={question}
            previous={questions[place - 1]}
            next={questions[place + 1]}
            onOpen={step}
          />
        ))}
      </div>
    </div>
  );
}

const sectionOf = (column: HTMLElement | null, id: string) =>
  column?.querySelector<HTMLElement>(`[data-question="${CSS.escape(id)}"]`) ?? null;
const headingOf = (column: HTMLElement | null, id: string) =>
  sectionOf(column, id)?.querySelector<HTMLElement>('h2') ?? null;

/** The question at the top of the column as it scrolls, or the last at its foot. */
function questionAt(column: HTMLElement): string | undefined {
  const all = [...column.querySelectorAll<HTMLElement>('[data-question]')];
  const isAtFoot = column.scrollTop + column.clientHeight >= column.scrollHeight - 1;
  const top = column.getBoundingClientRect().top + 1;
  const passed = all.filter(section => section.getBoundingClientRect().top <= top);
  return (isAtFoot ? all : passed).at(-1)?.dataset['question'];
}

/** Which question is being read. One the teacher goes to stays so where the column can't bring it to the top. */
function useColumn(asked: string | undefined) {
  const column = useRef<HTMLDivElement>(null);
  /** Where going to a question left the column. */
  const left = useRef<number | null>(null);
  const [seen, setSeen] = useState<string | undefined>(undefined);
  const goTo = (id: string) => {
    const section = sectionOf(column.current, id);
    if (!section || !column.current) return;
    section.scrollIntoView({ block: 'start' });
    left.current = column.current.scrollTop;
    setSeen(id);
  };
  const begin = useEffectEvent(() => asked && goTo(asked));
  useEffect(() => {
    begin();
  }, []);
  const onScroll = () => {
    if (!column.current || column.current.scrollTop === left.current) return;
    left.current = null;
    setSeen(questionAt(column.current));
  };
  return { column, seen, goTo, onScroll };
}

interface Of {
  readonly grading: Grading;
  readonly question: QuizQuestion;
}

function Panel(
  props: Of & {
    readonly previous: QuizQuestion | undefined;
    readonly next: QuizQuestion | undefined;
    readonly onOpen: (id: string) => void;
  },
) {
  const { grading, question } = props;
  const { classId, assessmentId } = grading;
  const { rows, once } = question;
  const did = useDoor(() => readRowPoints(classId, assessmentId));
  const list = useRef<HTMLUListElement>(null);
  useGlide(list);
  return (
    <section className={css['question']} aria-label={`Question ${question.number}`} data-question={question.id}>
      <Head {...props} />
      <div className={css['body']}>
        <About grading={grading} question={question} />
        <ForEveryone grading={grading} question={question} />
        {did?.questionId === question.id && (
          <Done
            words={rowPointsWords(did)}
            onUndo={() => void undoRowPoints(classId, assessmentId).catch(reportError)}
          />
        )}
        {rows.length > 0 && (
          <ul ref={list} className={css['rows']}>
            {rows.map(row => (
              <AnswerRow key={row.id} grading={grading} question={question} row={row} />
            ))}
          </ul>
        )}
        {onceWords(question) && <h3 className={css['heading']}>{onceWords(question)}</h3>}
        {once.length > 0 && (
          <ol className={css['rows']}>
            {once.map(row => (
              <OnceRow key={row.id} grading={grading} question={question} row={row} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function Head(props: {
  readonly question: QuizQuestion;
  readonly previous: QuizQuestion | undefined;
  readonly next: QuizQuestion | undefined;
  readonly onOpen: (id: string) => void;
}) {
  const { question, previous, next, onOpen } = props;
  return (
    <header className={links['head']}>
      <h2 className={css['title']}>
        <b>Question {question.number}</b>
        <span>{question.prompt}</span>
      </h2>
      <div className={links['tools']}>
        <button
          type="button"
          className={links['button']}
          aria-label={LABELS.previousQuestion}
          disabled={!previous}
          onClick={() => previous && onOpen(previous.id)}
        >
          <span className={links['previous']}>
            <Icon name="next" />
          </span>
        </button>
        <button type="button" className={links['button']} disabled={!next} onClick={() => next && onOpen(next.id)}>
          {LABELS.nextQuestion}
          <Icon name="next" />
        </button>
      </div>
    </header>
  );
}

/** Its passage, and how many of its answers are right. */
function About({ grading, question }: Of) {
  const { assessed, right, passage, picture } = question;
  const words = rightWords(question);
  return (
    <>
      <Passage passage={passage} />
      {picture && <Picture classId={grading.classId} assessmentId={grading.assessmentId} id={picture} />}
      {words && (
        <div className={css['meter']}>
          <progress max={assessed} value={right} aria-label={words} />
          {words}
        </div>
      )}
      {question.mostPicked && <p>{mostPickedWords(question)}</p>}
    </>
  );
}

function Passage({ passage }: Pick<QuizQuestion, 'passage'>) {
  const [isShown, setIsShown] = useState(false);
  if (!passage) return null;
  return (
    <div className={css['passage']}>
      <b>{passage.title}</b>
      <button type="button" className={links['button']} aria-expanded={isShown} onClick={() => setIsShown(!isShown)}>
        <Icon name="eye" />
        {isShown ? LABELS.hidePassage : LABELS.showPassage}
      </button>
      {isShown && <p>{passage.text}</p>}
    </div>
  );
}

/** What can be done to the question for the whole class, or what has been, with the way back. */
function ForEveryone({ grading, question }: Of) {
  const { classId, assessmentId, act, ask } = grading;
  const { forEveryone, isByLevel } = question;
  const place = useRef<HTMLDivElement>(null);
  const set = async (to: QuizQuestion['forEveryone']) => {
    await act(() => setForEveryone({ classId, assessmentId, questionId: question.id }, to));
    place.current?.querySelector('button')?.focus(); // the one pressed has gone
  };
  const setAsked = async (to: 'fullPoints' | 'dropped') => {
    if (await ask(to === 'dropped' ? dropAsk(question) : fullPointsAsk(question))) await set(to);
  };
  return (
    <div ref={place} className={css['acts']}>
      {forEveryone === 'nothing' ? (
        <>
          {!isByLevel && <Act icon="check" words={LABELS.giveFullPoints} onPress={() => setAsked('fullPoints')} />}
          <Act icon="close" words={LABELS.drop} onPress={() => setAsked('dropped')} />
        </>
      ) : (
        <>
          <span className={links['tag']}>
            {forEveryone === 'dropped' ? LABELS.droppedForAll : LABELS.fullPointsForAll}
          </span>
          <Act icon="undo" words={LABELS.putItBack} onPress={() => set('nothing')} />
        </>
      )}
    </div>
  );
}

const Act = (props: {
  readonly icon: 'undo' | 'check' | 'close';
  readonly words: string;
  readonly onPress: () => Promise<void>;
}) => (
  <button type="button" className={links['button']} onClick={() => void props.onPress().catch(reportError)}>
    <Icon name={props.icon} />
    {props.words}
  </button>
);
