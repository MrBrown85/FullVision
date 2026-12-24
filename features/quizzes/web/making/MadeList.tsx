import { Fragment, useRef } from 'react';
import type { MadePassage, MadeQuestion } from '../../../../data-api/quizMade.ts';
import type { QuizCompetency } from '../../../../data-api/quizMaking.ts';
import { closed, opened, passageName, passageWords, rowOf } from '../../model/making.ts';
import { isListed } from '../../model/settings.ts';
import links from '../Links.module.css';
import { useGlide } from '../useGlide.ts';
import css from './Maker.module.css';
import parts from './parts.module.css';
import { PassageEditor, PassageMenu } from './PassageEditor.tsx';
import { QuestionEditor } from './QuestionEditor.tsx';
import { QuestionMenu } from './QuestionMenu.tsx';
import type { Made } from './useMaking.ts';

/** The questions, a passage's under it, with one open at a time. */
export function MadeList(props: Made & { readonly competencies: readonly QuizCompetency[] }) {
  const { making, maker } = props;
  const { questions, passages } = making.quiz;
  const list = useRef<HTMLOListElement>(null);
  useGlide(list);
  const focusRow = (key: string) =>
    setTimeout(() => list.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(key)}"]`)?.focus());
  const shown = questions.filter(each => each.key === making.open || isListed(each, making.only, maker.on));
  const line = (question: MadeQuestion) => (
    <Line key={question.key} {...props} question={question} onClosed={focusRow} />
  );
  const group = (passage: MadePassage) => (
    <Group key={passage.id} {...props} passage={passage} onClosed={focusRow}>
      {shown.filter(({ passageId }) => passageId === passage.id).map(line)}
    </Group>
  );
  const isFirstUnder = ({ key, passageId }: MadeQuestion) =>
    questions.find(each => each.passageId === passageId)?.key === key;
  // A passage with no question yet is at the end.
  const empty = passages.filter(({ id }) => !questions.some(({ passageId }) => passageId === id));
  return (
    <ol ref={list} className={parts['list']}>
      {questions.map(question => {
        const passage = passages.find(({ id }) => id === question.passageId);
        if (!passage) return shown.includes(question) && line(question);
        return isFirstUnder(question) && <Fragment key={question.key}>{group(passage)}</Fragment>;
      })}
      {empty.map(group)}
    </ol>
  );
}

type Closes = { readonly onClosed: (key: string) => unknown };

function Line(
  props: Made & Closes & { readonly question: MadeQuestion; readonly competencies: readonly QuizCompetency[] },
) {
  const { maker, making, question, competencies } = props;
  const { on, assessmentId, update } = maker;
  const { key } = question;
  const competency = competencies.find(({ id }) => id === question.competencyId)?.name ?? '';
  const row = rowOf(making, question, on, competency);
  if (making.open === key) {
    return (
      <li data-glide={key}>
        <QuestionEditor {...props} key={key} number={row.number} onClosed={() => props.onClosed(key)} />
      </li>
    );
  }
  return (
    <li data-glide={key} className={css['line']}>
      <button
        type="button"
        className={css['row']}
        data-row={key}
        onClick={() => update(now => opened(closed(now, on, assessmentId), key))}
      >
        <b>{row.number}</b>
        <span className={css['words']}>{row.words}</span>
        {row.changed && <span className={links['tag']}>{row.changed}</span>}
        {row.problem ? <span className={parts['problem']}>{row.problem}</span> : <span>{row.competency}</span>}
        <span>{row.worth}</span>
      </button>
      <QuestionMenu {...props} number={row.number} />
    </li>
  );
}

function Group(
  props: Made & Closes & { readonly passage: MadePassage; readonly children: readonly React.ReactNode[] },
) {
  const { maker, making, passage, children } = props;
  const { on, assessmentId, update } = maker;
  const { id, title } = passage;
  if (making.open === id) {
    return (
      <li data-glide={id}>
        <PassageEditor {...props} key={id} onClosed={() => props.onClosed(id)} />
      </li>
    );
  }
  if (making.only !== null && !children.length) return null;
  const { words, isProblem } = passageWords(making, id);
  return (
    <li data-glide={id} className={parts['stack']}>
      <div className={css['line']}>
        <button
          type="button"
          className={css['row']}
          data-row={id}
          onClick={() => update(now => opened(closed(now, on, assessmentId), id))}
        >
          <b className={css['words']}>{passageName(title)}</b>
          <span className={isProblem ? parts['problem'] : undefined}>{words}</span>
        </button>
        <PassageMenu {...props} />
      </div>
      {children.length > 0 && <ol className={css['under']}>{children}</ol>}
    </li>
  );
}
