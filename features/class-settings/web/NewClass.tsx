import { useEffect, useState } from 'react';
import { loadCurriculum, readCurriculumState } from '../../../data-api/curriculum.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { createClass, keepHalfMade, readHalfMade } from '../../../data-api/newClass.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { newClassSays } from '../model/actions.ts';
import { LABELS } from '../model/labels.ts';
import type { NewClassDraft } from '../model/newClass.ts';
import {
  aboutSaid,
  canCreate,
  courseLines,
  halfMade,
  isBegun,
  makeOwn,
  nameOf,
  sharesSaid,
  wantedOf,
} from '../model/newClass.ts';
import { ChooseCourses } from './ChooseCourses.tsx';
import { NameClass } from './NameClass.tsx';
import css from './NewClass.module.css';
import parts from './Parts.module.css';
import { useRead } from './useRead.ts';

interface Props {
  readonly ask: Ask;
  readonly say: (words: string) => void;
  readonly onMade: (classId: ClassId) => void;
  readonly onCancel: () => void;
  /** The step the address names, so the browser's Back returns from the second to the first. */
  readonly step: NewClassDraft['step'];
  readonly onStep: (step: NewClassDraft['step']) => void;
}

/** What is chosen is kept on this device until the class is made or Cancel is answered. */
function useNewClass({ ask, say, onMade, onCancel, step, onStep }: Props) {
  const [kept, setDraft] = useState(() => halfMade(readHalfMade()));
  const draft = { ...kept, step };
  const [isMaking, setIsMaking] = useState(false);
  const change = (to: NewClassDraft) => {
    keepHalfMade(isBegun(to) ? JSON.stringify(to) : '');
    setDraft(to);
    if (to.step !== step) onStep(to.step);
  };
  const cancel = async () => {
    const question = { title: LABELS.discardClass, message: LABELS.discardClassWords, isDanger: true };
    if (isBegun(draft) && !(await ask({ ...question, yes: LABELS.discard, no: LABELS.keepEditing }))) return;
    keepHalfMade('');
    onCancel();
  };
  const create = async () => {
    setIsMaking(true);
    const made = await createClass(wantedOf(draft)).finally(() => setIsMaking(false));
    const words = newClassSays(made);
    if (words) say(words);
    if (!made.classId) return;
    keepHalfMade('');
    onMade(made.classId);
  };
  return {
    draft,
    change,
    isMaking,
    cancel: () => void cancel().catch(reportError),
    create: () => void create().catch(reportError),
  };
}

/** New Class: Choose Courses, then Name Your Class, with the class as it is made beside both. */
export function NewClass(props: Props) {
  const { draft, change, isMaking, cancel, create } = useNewClass(props);
  const state = useDoor(readCurriculumState);
  useEffect(() => {
    loadCurriculum().catch(reportError);
  }, []);
  const { step } = draft;
  const isHere = state === 'here';
  return (
    <div>
      <Steps step={step} />
      <div className={css['body']}>
        <div className={css['main']}>
          {!isHere && (step === 1 || draft.courses.length > 0) ? (
            <NoCurriculum hasFailed={state === 'failed'} onOwn={() => change(makeOwn(draft))} />
          ) : step === 1 ? (
            <ChooseCourses draft={draft} onChange={change} />
          ) : (
            <NameClass draft={draft} onChange={change} />
          )}
        </div>
        <YourClass draft={draft} onChange={change} />
      </div>
      <footer className={css['foot']}>
        <button type="button" className={parts['outline']} onClick={cancel}>
          {LABELS.cancel}
        </button>
        {step === 2 && (
          <button type="button" className={parts['outline']} onClick={() => change({ ...draft, step: 1 })}>
            {LABELS.back}
          </button>
        )}
        {step === 1 ? (
          <button
            type="button"
            className={parts['main']}
            disabled={!draft.courses.length || !isHere}
            onClick={() => change({ ...draft, step: 2 })}
          >
            {LABELS.next}
          </button>
        ) : (
          <button type="button" className={parts['main']} disabled={isMaking || !canCreate(draft)} onClick={create}>
            {isMaking ? LABELS.creating : LABELS.createClass}
          </button>
        )}
      </footer>
    </div>
  );
}

const Steps = ({ step }: Pick<NewClassDraft, 'step'>) => (
  <ol className={css['steps']}>
    {[LABELS.chooseCourses, LABELS.nameYourClass].map((name, at) => (
      <li key={name} aria-current={at + 1 === step ? 'step' : undefined}>
        <span>{at + 1 < step ? '✓' : at + 1}</span> {name}
      </li>
    ))}
  </ol>
);

const NoCurriculum = ({ hasFailed, onOwn }: { readonly hasFailed: boolean; readonly onOwn: () => void }) => (
  <Card>
    <p role="status">{hasFailed ? LABELS.noCurriculumYet : LABELS.loadingCurriculum}</p>
    {hasFailed && (
      <div>
        <button type="button" className={parts['main']} onClick={onOwn}>
          {LABELS.customClass}
        </button>
      </div>
    )}
  </Card>
);

/** The class as it is made. */
function YourClass(props: { readonly draft: NewClassDraft; readonly onChange: (draft: NewClassDraft) => void }) {
  const { draft, onChange } = props;
  const lines = useRead(() => courseLines(draft));
  const shares = sharesSaid(draft);
  const drop = (key: string) => onChange({ ...draft, courses: draft.courses.filter(each => each !== key) });
  return (
    <aside className={css['rail']} aria-label={LABELS.yourClass}>
      <Card title={LABELS.yourClass}>
        <div className={css['preview']}>
          <strong>{nameOf(draft).trim() || LABELS.newClassName}</strong>
          <p className={parts['hint']}>{aboutSaid(draft)}</p>
          {lines.map(({ key, name, says }) => (
            <div key={key} className={css['course']}>
              <strong>{name}</strong>
              {draft.step === 1 && (
                <button type="button" aria-label={`${LABELS.takeOut} ${name}`} onClick={() => drop(key)}>
                  ×
                </button>
              )}
              <span>{says}</span>
            </div>
          ))}
        </div>
        {shares && <p className={parts['hint']}>{shares}</p>}
      </Card>
    </aside>
  );
}
