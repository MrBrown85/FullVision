import { useRef, useState } from 'react';
import type { QuizRow } from '../../../data-api/quizQuestions.ts';
import { commentOnRow, countAsRight, giveRowPoints, rowBackToKey } from '../../../data-api/quizQuestions.ts';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { plural } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import { changeWords, fixedPoints, NAMES_SHOWN, observeWords, rowWords, showWords } from '../model/questions.ts';
import css from './AnswerRow.module.css';
import links from './Links.module.css';
import { NoteBox } from './NoteBox.tsx';
import { Observe } from './Observe.tsx';
import { PointsBox } from './PointsBox.tsx';
import type { RowOf } from './RowParts.tsx';
import { CountAsRight, Name, rowAt } from './RowParts.tsx';
import { Sign } from './Sign.tsx';

/** One answer: how it is marked, its points, and how many gave it. Opened, who they are. */
export function AnswerRow(props: RowOf) {
  const { grading, question, row } = props;
  const [isOpen, setIsOpen] = useState(false);
  const { act } = grading;
  const [change, fixed] = [changeWords(row), fixedPoints(question)];
  const isOthers = row.others.length > 0;
  return (
    <li className={css['row']} data-glide={row.id}>
      <Sign result={row.result} />
      <span className={css['words']}>
        {rowWords(row)}
        {change && <span className={links['tag']}>{change}</span>}
        {row.canCount && <CountAsRight {...props} />}
        {row.canGoBack && (
          <button
            type="button"
            className={links['link']}
            onClick={() => void act(() => rowBackToKey(rowAt(props))).catch(reportError)}
          >
            <Icon name="back" />
            {LABELS.backToKey}
          </button>
        )}
      </span>
      {isOthers || fixed ? (
        <span className={css['fixed']}>{isOthers ? '' : fixed}</span>
      ) : (
        <PointsBox
          label={`${LABELS.pointsForAnswer} on Question ${question.number}`}
          number={question.number}
          points={row.points}
          worth={question.worth}
          onGive={points => void act(() => giveRowPoints(rowAt(props), points)).catch(reportError)}
        />
      )}
      <span className={css['bar']} data-result={row.result} aria-hidden="true">
        <span style={{ width: `${(100 * row.who.length) / (question.answered || 1)}%` }} />
      </span>
      <Count row={row} isOpen={isOpen} onPress={() => setIsOpen(!isOpen)} />
      {isOpen && <div className={css['open']}>{isOthers ? <Others {...props} /> : <Opened {...props} />}</div>}
    </li>
  );
}

/** How many gave it. Pointed at, their names. */
function Count(props: { readonly row: QuizRow; readonly isOpen: boolean; readonly onPress: () => void }) {
  const { row, isOpen } = props;
  const [isPointed, setIsPointed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const names = row.who.slice(0, NAMES_SHOWN);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={css['count']}
        aria-expanded={isOpen}
        aria-label={showWords(row)}
        onClick={props.onPress}
        onPointerEnter={() => setIsPointed(true)}
        onPointerLeave={() => setIsPointed(false)}
        onFocus={event => setIsPointed(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setIsPointed(false)}
      >
        {row.who.length}
        <Icon name="chevron" />
      </button>
      {isPointed && !isOpen && (
        <HoverCard
          look="card"
          className={css['names']}
          on={() => button.current}
          place={(on, card) => centredAt(on.bottom + 4, on, card)}
          isGoneOnScroll
          onGone={() => setIsPointed(false)}
        >
          {names.map(({ id, name }) => (
            <span key={id}>{name}</span>
          ))}
          {row.who.length > names.length && (
            <b>
              {LABELS.showAll} {row.who.length}
            </b>
          )}
        </HoverCard>
      )}
    </>
  );
}

/** Under a row: what can be taken out of the key again, a comment for everyone in it, and who they are. */
function Opened(props: RowOf) {
  const { grading, question, row } = props;
  const [isObserving, setIsObserving] = useState(false);
  const { act } = grading;
  return (
    <>
      {row.counted.map(words => (
        <button
          key={words}
          type="button"
          className={links['link']}
          onClick={() => void act(() => countAsRight(rowAt(props), false, words)).catch(reportError)}
        >
          <Icon name="back" />
          Stop Counting “{words}”
        </button>
      ))}
      <NoteBox
        label={`Comment for all ${row.who.length} who gave this answer`}
        note={row.note}
        isFirst={false}
        onSave={note => void act(() => commentOnRow(rowAt(props), note)).catch(reportError)}
      />
      <button type="button" className={links['link']} onClick={() => setIsObserving(true)}>
        <Icon name="edit" />
        {observeWords(row.who.length)}
      </button>
      <ul className={css['who']}>
        {row.who.map(({ id, name }) => (
          <li key={id}>
            <Name grading={grading} id={id}>
              {name}
            </Name>
          </li>
        ))}
      </ul>
      {isObserving && (
        <Observe
          grading={grading}
          question={question}
          row={row}
          onDone={count => {
            setIsObserving(false);
            if (count) grading.say(`Observation recorded for ${plural(count, 'student')}.`);
          }}
        />
      )}
    </>
  );
}

/** Wrong answers given once, each with its student and points. */
function Others({ grading, question, row }: RowOf) {
  return (
    <ul className={css['others']}>
      {row.others.map(each => {
        const of = { grading, question, row: each };
        const [student] = each.who;
        return (
          student && (
            <li key={each.id}>
              <b>{each.words}</b>
              <Name grading={grading} id={student.id}>
                {student.name}
              </Name>
              {each.canCount && <CountAsRight {...of} />}
              <PointsBox
                label={`Points for ${student.name} on Question ${question.number}`}
                number={question.number}
                points={each.points}
                worth={question.worth}
                onGive={points => void grading.act(() => giveRowPoints(rowAt(of), points)).catch(reportError)}
              />
            </li>
          )
        );
      })}
    </ul>
  );
}
