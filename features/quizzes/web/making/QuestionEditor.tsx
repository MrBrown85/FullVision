import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { MadeQuestion, QuizQuestionKind } from '../../../../data-api/quizMade.ts';
import { isMadeByLevel, madePoints, takesExplanation } from '../../../../data-api/quizMadeSave.ts';
import type { QuizCompetency } from '../../../../data-api/quizMaking.ts';
import { takesByLevel } from '../../../../data-api/quizMaking.ts';
import { ChoiceMenu } from '../../../../ui/ChoiceMenu.tsx';
import { Field } from '../../../../ui/Field.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { Stepper } from '../../../../ui/Stepper.tsx';
import { KINDS, kindName, MOST, withKind } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import { changeQuestion, closed } from '../../model/making.ts';
import { answeredAs, problemsOf } from '../../model/problems.ts';
import links from '../Links.module.css';
import { BlanksEdit } from './BlanksEdit.tsx';
import { ChoiceEdit, TrueFalseEdit } from './ChoiceEdit.tsx';
import css from './Maker.module.css';
import { MatchEdit } from './MatchEdit.tsx';
import { NumberEdit } from './NumberEdit.tsx';
import { OrderEdit } from './OrderEdit.tsx';
import type { EditorOf } from './parts.tsx';
import { Choose, OpenCard, Problem, problemAt } from './parts.tsx';
import { PictureEdit } from './PictureEdit.tsx';
import { QuestionMenu } from './QuestionMenu.tsx';
import { ShortEdit } from './ShortEdit.tsx';
import { TextEdit } from './TextEdit.tsx';
import type { Made } from './useMaking.ts';

const EDITORS: Readonly<Record<QuizQuestionKind, (props: EditorOf) => React.ReactNode>> = {
  choice: ChoiceEdit,
  true_false: TrueFalseEdit,
  number: NumberEdit,
  short: ShortEdit,
  blanks: BlanksEdit,
  match: MatchEdit,
  order: OrderEdit,
  text: TextEdit,
};

/** The open question. */
export function QuestionEditor(
  props: Made & {
    readonly question: MadeQuestion;
    readonly number: number;
    readonly competencies: readonly QuizCompetency[];
    /** It closed: the keyboard goes to its row. */
    readonly onClosed: () => void;
  },
) {
  const { maker, making, question, number } = props;
  const { on, assessmentId, update } = maker;
  const box = useRef<HTMLDivElement>(null);
  const [isAdding, setIsAdding] = useState(false);
  const shows = making.isTried || making.left.includes(question.key);
  const problems = shows ? problemsOf(question, on) : [];
  const change = (to: MadeQuestion) => update(now => changeQuestion(now, to));
  const editor: EditorOf = {
    question,
    on,
    isLocked: answeredAs(on, question.id) !== null,
    problems,
    onChange: change,
  };
  useFirstWrong(box, making.isTried);
  const done = () => {
    update(now => closed(now, on, assessmentId));
    props.onClosed();
  };
  const hasPicture = question.picture !== null || isAdding;
  const cancelPicture = () => {
    setIsAdding(false);
    if (question.picture) change({ ...question, picture: null });
    setTimeout(() => box.current?.querySelector<HTMLElement>('[data-add-picture]')?.focus());
  };
  return (
    <OpenCard label={`Question ${number}`} cardRef={box} onEscape={done}>
      <Top {...props} editor={editor} hasPicture={hasPicture} onAddPicture={() => setIsAdding(true)} />
      <Body editor={editor}>
        {hasPicture && <PictureEdit {...editor} assessmentId={assessmentId} onCancel={cancelPicture} />}
      </Body>
      <Foot editor={editor} competencies={props.competencies} onDone={done} />
    </OpenCard>
  );
}

/** Its words, what goes under them, and its kind's own part. */
function Body({ editor, children }: { readonly editor: EditorOf; readonly children: React.ReactNode }) {
  const { question, problems, onChange: change } = editor;
  const Kind = EDITORS[question.kind];
  return (
    <>
      <Field
        label={LABELS.question}
        lines={2}
        isFirst
        maxLength={MOST.prompt}
        text={question.prompt}
        problem={problemAt(problems, 'prompt')}
        onType={prompt => change({ ...question, prompt })}
      />
      {children}
      <Kind {...editor} />
      {takesExplanation(question.kind) && (
        <Field
          label={LABELS.explanation}
          isOptional
          maxLength={MOST.explanation}
          text={question.explanation}
          onType={explanation => change({ ...question, explanation })}
        />
      )}
    </>
  );
}

/** Save was stopped here: the keyboard goes to the first thing wrong. */
function useFirstWrong(box: React.RefObject<HTMLElement | null>, isTried: boolean): void {
  const go = useEffectEvent(() =>
    box.current?.querySelector<HTMLElement>('[aria-invalid=true], [data-wrong]')?.focus(),
  );
  useEffect(() => {
    if (isTried) go();
  }, [isTried]);
}

/** Its number and its kind, which can't change once it is answered. */
function Top(
  props: Made & {
    readonly question: MadeQuestion;
    readonly number: number;
    readonly editor: EditorOf;
    readonly hasPicture: boolean;
    readonly onAddPicture: () => void;
  },
) {
  const { question, number, editor } = props;
  return (
    <div className={css['top']}>
      <b>Question {number}</b>
      {editor.isLocked ? (
        <>
          <span>{kindName(question.kind)}</span>
          <span className={links['tag']}>
            <Icon name="lock" /> {LABELS.locked}
          </span>
        </>
      ) : (
        <ChoiceMenu
          label={`${LABELS.questionType}: ${kindName(question.kind)}`}
          choices={KINDS.map(({ kind, name }) => ({ id: kind, name }))}
          chosen={question.kind}
          placement="bottom start"
          isBoxed
          onChoose={kind => editor.onChange(withKind(question, kind))}
        >
          {kindName(question.kind)}
          <Icon name="chevron" />
        </ChoiceMenu>
      )}
      <span className={css['end']}>
        {!props.hasPicture && (
          <button type="button" className={links['link']} data-add-picture onClick={props.onAddPicture}>
            <Icon name="photo" />
            {LABELS.addPicture}
          </button>
        )}
        <QuestionMenu {...props} />
      </span>
    </div>
  );
}

/** Its competency, what it is worth, and Done. */
function Foot(props: {
  readonly editor: EditorOf;
  readonly competencies: readonly QuizCompetency[];
  readonly onDone: () => void;
}) {
  const { editor, competencies } = props;
  const { question, on, problems, onChange } = editor;
  const isByLevel = isMadeByLevel(question);
  const mayBeByLevel =
    question.kind === 'text' && (isByLevel || takesByLevel(on.classId, on.scoring === 'competencies'));
  const points = madePoints(question) ?? 0;
  const step = (by: 1 | -1) =>
    onChange({ ...question, points: String(Math.min(MOST.points, Math.max(0, points + by))) });
  return (
    <>
      <div className={css['foot']}>
        <Competency editor={editor} competencies={competencies} />
        {mayBeByLevel && <AssessedBy editor={editor} />}
        {!isByLevel && (
          <span className={css['line']}>
            {LABELS.points}
            <Stepper
              label={LABELS.points}
              less={LABELS.pointLess}
              more={LABELS.pointMore}
              text={question.points}
              isLeast={points <= 0}
              onType={typed => onChange({ ...question, points: typed })}
              onStep={step}
            />
          </span>
        )}
        <button type="button" className={css['done']} onClick={props.onDone}>
          <Icon name="check" />
          {LABELS.done}
        </button>
      </div>
      <Problem>{problemAt(problems, 'competency')}</Problem>
      <Problem>{problemAt(problems, 'points')}</Problem>
    </>
  );
}

function Competency(props: { readonly editor: EditorOf; readonly competencies: readonly QuizCompetency[] }) {
  const { competencies } = props;
  const { question, onChange } = props.editor;
  const named = competencies.find(({ id }) => id === question.competencyId);
  return (
    <ChoiceMenu
      label={`${LABELS.competency}: ${named?.name ?? LABELS.noCompetency}`}
      choices={[
        ...competencies.map(({ id, name }) => ({ id: String(id), name })),
        { id: '', name: LABELS.noCompetency },
      ]}
      chosen={String(named?.id ?? '')}
      placement="bottom start"
      isBoxed
      onChoose={id => onChange({ ...question, competencyId: competencies.find(each => each.id === id)?.id ?? null })}
    >
      {named?.name ?? LABELS.noCompetency}
      <Icon name="chevron" />
    </ChoiceMenu>
  );
}

/** Points, or a level for the whole answer. */
function AssessedBy({ editor }: { readonly editor: EditorOf }) {
  const { question, onChange } = editor;
  const isByLevel = isMadeByLevel(question);
  return (
    <Choose
      label={LABELS.assessedBy}
      choices={[
        { id: 'points', name: LABELS.points },
        { id: 'level', name: LABELS.level },
      ]}
      chosen={isByLevel ? 'level' : 'points'}
      onChoose={id => {
        const own = question.points === '0' && id === 'points' ? '1' : question.points; // a saved one had none
        onChange({ ...question, points: own, text: { ...question.text, isByLevel: id === 'level' } });
      }}
    />
  );
}
