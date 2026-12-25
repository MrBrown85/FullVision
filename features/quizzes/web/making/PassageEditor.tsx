import type { MadePassage } from '../../../../data-api/quizMade.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { Field } from '../../../../ui/Field.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { MOST } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import type { Making } from '../../model/making.ts';
import {
  added,
  canMovePassage,
  changePassage,
  closed,
  isFull,
  opened,
  passageMoved,
  passageName,
  passageRemoved,
  rowOf,
} from '../../model/making.ts';
import { passageProblems } from '../../model/problems.ts';
import { focusSoon, morePlace, UNDO_PLACE } from './focusSoon.ts';
import css from './Maker.module.css';
import parts from './parts.module.css';
import { Add, Named, OpenCard, Problem } from './parts.tsx';
import type { Made } from './useMaking.ts';

/** The open passage: its title, its text, and its questions. */
export function PassageEditor(props: Made & { readonly passage: MadePassage; readonly onClosed: () => void }) {
  const { maker, making, passage } = props;
  const { on, assessmentId, update } = maker;
  const { id, title, text } = passage;
  const problems = shownProblems(making, id);
  const done = () => {
    update(now => closed(now, on, assessmentId));
    props.onClosed();
  };
  return (
    <OpenCard label={LABELS.passage} onEscape={done}>
      <Field
        label={LABELS.title}
        isFirst
        maxLength={MOST.passageTitle}
        text={title}
        problem={problems?.title || undefined}
        onType={words => update(now => changePassage(now, id, { title: words }))}
      />
      <Field
        label={LABELS.text}
        lines={8}
        maxLength={MOST.passageText}
        text={text}
        problem={problems?.text || undefined}
        onType={words => update(now => changePassage(now, id, { text: words }))}
      />
      <Under {...props} />
      <div className={css['foot']}>
        <button type="button" className={css['done']} onClick={done}>
          <Icon name="check" />
          {LABELS.done}
        </button>
      </div>
    </OpenCard>
  );
}

const shownProblems = (making: Making, id: string) =>
  making.isTried || making.left.includes(id) ? passageProblems(making.quiz, id) : null;

/** The questions under it: each opens. */
function Under({ maker, making, passage }: Made & { readonly passage: MadePassage }) {
  const { on, assessmentId, update } = maker;
  const { id } = passage;
  const under = making.quiz.questions.filter(({ passageId }) => passageId === id);
  const problems = shownProblems(making, id);
  return (
    <Named name={LABELS.under}>
      <ul className={parts['list']}>
        {under.map(question => {
          const { key, number, words, kind, worth } = rowOf(making, question, on, '');
          return (
            <li key={key}>
              <button type="button" className={css['row']} onClick={() => update(now => opened(now, key))}>
                <b>{number}</b>
                <span className={css['words']}>{words}</span>
                <span>{kind}</span>
                <span>{worth}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <Add
        isOff={isFull(making.quiz)}
        onPress={() => update(now => added(closed(now, on, assessmentId), 'choice', on, id))}
      >
        {LABELS.addUnder}
      </Add>
      <Problem>{problems?.questions}</Problem>
    </Named>
  );
}

export function PassageMenu({ maker, making, passage }: Made & { readonly passage: MadePassage }) {
  const { on, assessmentId, update } = maker;
  const { id, title } = passage;
  const move = (by: 1 | -1) => () => {
    update(now => passageMoved(closed(now, on, assessmentId), id, by));
    focusSoon(morePlace(id));
  };
  const remove = () => {
    update(now => passageRemoved(closed(now, on, assessmentId), id));
    focusSoon(UNDO_PLACE);
  };
  return (
    <ActionMenu
      label={`More for Passage: ${passageName(title)}`}
      actions={[
        { name: LABELS.moveUp, icon: 'arrowUp', isOff: !canMovePassage(making, id, -1), onChoose: move(-1) },
        { name: LABELS.moveDown, icon: 'arrowDown', isOff: !canMovePassage(making, id, 1), onChoose: move(1) },
        { name: LABELS.removePassage, icon: 'trash', isDanger: true, onChoose: remove },
      ]}
    />
  );
}
