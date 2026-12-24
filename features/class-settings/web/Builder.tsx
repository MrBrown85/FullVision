import type { DragEvent, ReactNode } from 'react';
import { useState } from 'react';
import { saveOwn } from '../../../data-api/reflections.ts';
import type { OwnKind } from '../../../data-api/reflectQuestions.ts';
import { todayFor } from '../../../data-api/termDates.ts';
import type { ReflectDraft, Problems } from '../model/builder.ts';
import {
  draftProblems,
  dropCard,
  isDraftChanged,
  kindAbove,
  KIND_CHOICES,
  MOST,
  toOwn,
  toQuestion,
} from '../model/builder.ts';
import { LABELS } from '../model/labels.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { Box } from '../../../ui/Box.tsx';
import css from './Builder.module.css';
import { BuilderCard } from './BuilderCard.tsx';
import parts from './Parts.module.css';
import { Problem } from './Problem.tsx';
import { QuestionViews } from './QuestionView.tsx';
import type { TabProps } from './TabProps.ts';
import type { Editing } from './useDraft.ts';
import { useDraft } from './useDraft.ts';
import { useGlide } from './useGlide.ts';

interface Props extends TabProps {
  readonly start: ReflectDraft;
  /** Saved, or thrown away. */
  readonly onClose: () => void;
}

/** New Reflection: a title, then question cards, one open at a time. The rest look as students will see them. */
export function Builder(props: Props) {
  const { of, say, start } = props;
  const editing = useDraft(of.id, start, say);
  const { draft, change, heard } = editing;
  const [isTried, setIsTried] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const problems = isTried ? draftProblems(draft, todayFor(of.id)) : null;
  return (
    <div className={parts['stack']}>
      <div className={css['top']}>
        <div className={parts['between']}>
          <h2 className={parts['title']}>{draft.id ? REFLECT_LABELS.editReflection : REFLECT_LABELS.newReflection}</h2>
          <button type="button" className={parts['outline']} onClick={() => setIsPreviewing(true)}>
            {REFLECT_LABELS.previewAs}
          </button>
        </div>
        <Heads editing={editing} />
        <Problem words={problems?.title} />
      </div>
      <Cards editing={editing} problems={problems} />
      <AddRow onAdd={kind => editing.addAt(draft.cards.length, kind)} />
      <Problem words={problems?.questions} />
      <Foot {...props} draft={draft} problems={problems} onTry={() => setIsTried(true)}>
        <label>
          <span className={parts['label']}>{REFLECT_LABELS.closesOptional}</span>{' '}
          <input
            type="date"
            className={parts['input']}
            value={draft.closes}
            onChange={event => change({ closes: event.target.value })}
          />
        </label>
        <Problem words={problems?.closes} />
      </Foot>
      <p role="status" className={parts['hint']}>
        {heard}
      </p>
      {isPreviewing && <Preview draft={draft} onClose={() => setIsPreviewing(false)} />}
    </div>
  );
}

const AddRow = ({ onAdd }: { readonly onAdd: (kind: OwnKind) => void }) => (
  <div className={parts['row']} role="group" aria-label={REFLECT_LABELS.addAQuestion}>
    <span className={parts['label']}>{REFLECT_LABELS.addAQuestion}</span>
    {KIND_CHOICES.map(({ id, name }) => (
      <button key={id} type="button" className={parts['chip']} onClick={() => onAdd(id)}>
        {name}
      </button>
    ))}
  </div>
);

/** The draft as students would see it. Nothing is sent. */
const Preview = ({ draft, onClose }: { readonly draft: ReflectDraft; readonly onClose: () => void }) => (
  <Box title={draft.title || REFLECT_LABELS.previewAs} wide={520} onClose={onClose}>
    <div className={css['phone']}>
      <p>{draft.about}</p>
      <QuestionViews questions={draft.cards.map(toQuestion)} isPlain />
    </div>
  </Box>
);

/** Enter goes from the title to the description, then to the first question. */
function Heads({ editing: { draft, change, goTo } }: { readonly editing: Editing }) {
  const [first] = draft.cards;
  const box = (name: 'title' | 'about', label: string, onEnter: () => void) => (
    <input
      id={`builder-draft-${name}`}
      className={css[name === 'title' ? 'title' : 'wide']}
      aria-label={label}
      placeholder={label}
      maxLength={MOST[name]}
      value={draft[name]}
      onChange={event => change({ [name]: event.target.value })}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onEnter();
        change({});
      }}
    />
  );
  return (
    <>
      {box('title', REFLECT_LABELS.title, () => goTo('draft', 'about'))}
      {box('about', REFLECT_LABELS.description, () => {
        const open = draft.open || first?.key;
        if (!open) return;
        change({ open });
        goTo(open, 'words');
      })}
    </>
  );
}

/** The questions. One is dragged by its ⠿; a heading takes those under it along. Between two, the pointer finds a way to
    add one there. */
function Cards({ editing, problems }: { readonly editing: Editing; readonly problems: Problems | null }) {
  const { cards } = editing.draft;
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const list = useGlide(cards.map(({ key }) => key).join('|'));
  const drop = (before: number) => {
    const from = cards.findIndex(({ key }) => key === dragged);
    if (dragged && from >= 0) editing.move(dropCard(cards, from, before), dragged);
    setDragged(null);
    setOver(null);
  };
  const target = (at: number) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragged) return;
      event.preventDefault();
      setOver(at);
    },
    onDrop: () => drop(at),
  });
  return (
    <ol ref={list} className={css['cards']}>
      {cards.map((card, at) => (
        <li key={card.key} data-glides={card.key} {...target(at)}>
          <Between onAdd={kind => editing.addAt(at, kind ?? kindAbove(cards, at))} />
          <BuilderCard
            {...{ card, at, editing }}
            isOver={over === at && dragged !== null && dragged !== card.key}
            problem={problems?.cards.get(card.key)}
            onDrag={isOn => setDragged(isOn ? card.key : null)}
          />
        </li>
      ))}
      <li {...target(cards.length)}>
        <Between onAdd={kind => editing.addAt(cards.length, kind ?? kindAbove(cards, cards.length))} />
      </li>
    </ol>
  );
}

/** For the pointer. The keyboard adds one from a card's ⋯. */
const Between = ({ onAdd }: { readonly onAdd: (kind: OwnKind | null) => void }) => (
  <div className={css['between']} aria-hidden="true">
    <button type="button" tabIndex={-1} className={parts['link']} onClick={() => onAdd(null)}>
      + {REFLECT_LABELS.addAQuestion}
    </button>
    <button type="button" tabIndex={-1} className={parts['link']} onClick={() => onAdd('section')}>
      + {REFLECT_LABELS.addAHeading}
    </button>
  </div>
);

interface FootProps extends Props {
  readonly draft: ReflectDraft;
  readonly problems: Problems | null;
  readonly onTry: () => void;
  readonly children: ReactNode;
}

function useSaving({ of, ask, start, draft, onTry, onClose }: FootProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const save = async (isOn: boolean) => {
    onTry();
    if (draftProblems(draft, todayFor(of.id))) return;
    setIsSaving(true);
    setHasFailed(false);
    const isSaved = await saveOwn(of.id, toOwn(draft, isOn));
    setIsSaving(false);
    setHasFailed(!isSaved);
    if (isSaved) onClose();
  };
  const cancel = async () => {
    const question = { title: REFLECT_LABELS.discardTitle, message: REFLECT_LABELS.discardWords, isDanger: true };
    if (isDraftChanged(draft, start) && !(await ask({ ...question, yes: REFLECT_LABELS.discard }))) return;
    onClose();
  };
  return { isSaving, hasFailed, save, cancel };
}

function Foot(props: FootProps) {
  const { draft, problems } = props;
  const { isSaving, hasFailed, save, cancel } = useSaving(props);
  const button = (name: string, isOn: boolean, look: 'main' | 'outline') => (
    <button
      type="button"
      className={parts[look]}
      disabled={isSaving}
      onClick={() => void save(isOn).catch(reportError)}
    >
      {name}
    </button>
  );
  return (
    <>
      <div className={css['foot']}>
        <div>{props.children}</div>
        <div className={parts['row']}>
          <button type="button" className={parts['outline']} onClick={() => void cancel().catch(reportError)}>
            {LABELS.cancel}
          </button>
          {draft.wasOn ? (
            button(REFLECT_LABELS.save, true, 'main')
          ) : (
            <>
              {button(REFLECT_LABELS.saveOff, false, 'outline')}
              {button(REFLECT_LABELS.saveOn, true, 'main')}
            </>
          )}
        </div>
      </div>
      {(problems || hasFailed) && (
        <p role="status" className={parts['notice']}>
          {problems ? REFLECT_LABELS.fixProblems : REFLECT_LABELS.notSaved}
        </p>
      )}
      {draft.hasAnswers && <p className={parts['hint']}>{REFLECT_LABELS.answersStay}</p>}
      <p className={parts['hint']}>{REFLECT_LABELS.otherClass}</p>
    </>
  );
}
