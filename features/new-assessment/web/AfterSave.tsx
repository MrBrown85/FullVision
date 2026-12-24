// The windows that follow a save, over whichever page is open by then.
import { useState, useSyncExternalStore } from 'react';
import type { CopyPlan } from '../../../data-api/classCopies.ts';
import type { CategoryId } from '../../../data-api/ids.ts';
import type { LinkedChange } from '../../../data-api/linkedCopies.ts';
import { Answers, Box } from '../../../ui/Box.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import type { Asks, SavedWork } from '../model/afterSave.ts';
import { afterSave } from '../model/afterSave.ts';
import {
  addWords,
  mustPickCategory,
  needsCheck,
  planNotes,
  updateNotes,
  updateQuestion,
  withCategory,
} from '../model/classes.ts';
import { LABELS } from '../model/labels.ts';
import css from './AfterSave.module.css';

type Asked =
  | {
      readonly what: 'update';
      readonly changes: readonly LinkedChange[];
      readonly answer: (chosen: readonly LinkedChange[]) => void;
    }
  | {
      readonly what: 'check';
      readonly plans: readonly CopyPlan[];
      /** The button's words, where they aren't the classes'. */
      readonly yes?: string;
      readonly answer: (plans: readonly CopyPlan[] | null) => void;
    };

let queue: readonly Asked[] = [];
const listeners = new Set<() => void>();

function setQueue(next: readonly Asked[]): void {
  queue = next;
  for (const listener of listeners) listener();
}

function listen(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Check Before Adding, for work brought from another class. Answers with the plans at once when there is nothing to check,
    and with null for Don’t Add. */
export function checkCopies(plans: readonly CopyPlan[], yes: string): Promise<readonly CopyPlan[] | null> {
  if (!plans.some(needsCheck)) return Promise.resolve(plans);
  return new Promise(answer => setQueue([...queue, { what: 'check', plans, yes, answer }]));
}

/** Does what the save left to do in other classes, asking as it goes. */
export function followSave(work: SavedWork, say: Asks['say']): void {
  const asks: Asks = {
    say,
    fail: reportError,
    update: changes => new Promise(answer => setQueue([...queue, { what: 'update', changes, answer }])),
    check: plans => new Promise(answer => setQueue([...queue, { what: 'check', plans, answer }])),
  };
  afterSave(work, asks).catch(reportError);
}

/** One at a time. */
export function AfterSave() {
  const [asked] = useSyncExternalStore(listen, () => queue);
  if (!asked) return null;
  const close = () => setQueue(queue.filter(each => each !== asked));
  if (asked.what === 'update')
    return (
      <Update
        changes={asked.changes}
        onAnswer={chosen => {
          asked.answer(chosen);
          close();
        }}
      />
    );
  return (
    <Check
      plans={asked.plans}
      yes={asked.yes}
      onAnswer={plans => {
        asked.answer(plans);
        close();
      }}
    />
  );
}

function Update(props: {
  readonly changes: readonly LinkedChange[];
  readonly onAnswer: (chosen: readonly LinkedChange[]) => void;
}) {
  const { changes, onAnswer } = props;
  const [left, setLeft] = useState<readonly LinkedChange[]>([]);
  const toggle = (one: LinkedChange) =>
    setLeft(left.includes(one) ? left.filter(each => each !== one) : [...left, one]);
  return (
    <Box wide={520} title={LABELS.updateOthers} onClose={() => onAnswer([])}>
      <p className={css['about']}>{updateQuestion(changes)}</p>
      <div className={css['list']}>
        {changes.map(one => (
          <div key={one.copy.classId} className={css['class']}>
            <label className={css['name']}>
              <input type="checkbox" checked={!left.includes(one)} onChange={() => toggle(one)} /> {one.copy.className}
            </label>
            <ul>
              {one.says.map(line => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {updateNotes(one).map(note => (
              <p key={note} className={css['about']}>
                {note}
              </p>
            ))}
          </div>
        ))}
      </div>
      <Answers
        yes={LABELS.update}
        no={LABELS.onlyThis}
        onAnswer={isYes => onAnswer(isYes ? changes.filter(one => !left.includes(one)) : [])}
      />
    </Box>
  );
}

/** Before it is added: a category picked in each class that has none by the name, and what will be left off. */
function Check(props: {
  readonly plans: readonly CopyPlan[];
  readonly yes: string | undefined;
  readonly onAnswer: (plans: readonly CopyPlan[] | null) => void;
}) {
  const { onAnswer } = props;
  const [plans, setPlans] = useState(props.plans);
  const [isStopped, setIsStopped] = useState(false);
  const pick = (plan: CopyPlan, id: CategoryId | '') =>
    setPlans(plans.map(one => (one === plan ? withCategory(plan, id || null) : one)));
  const answer = (isYes: boolean) => {
    if (!isYes) return onAnswer(null);
    if (!plans.some(plan => plan.needsCategory && !plan.categoryId)) return onAnswer(plans);
    setIsStopped(true);
    return requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };
  return (
    <Box wide={520} title={LABELS.checkFirst} keepsClicks onClose={() => onAnswer(null)}>
      <div className={css['list']}>
        {plans.map((plan, at) => {
          const first = props.plans[at] ?? plan;
          if (!needsCheck(first)) return null;
          return (
            <div key={at} className={css['class']}>
              <b className={css['name']}>{plan.heading ?? plan.className}</b>
              {mustPickCategory(first) && (
                <CategoryIn plan={plan} isStopped={isStopped} onChoose={id => pick(plan, id)} />
              )}
              {planNotes(plan).map(note => (
                <p key={note} className={css['about']}>
                  {note}
                </p>
              ))}
            </div>
          );
        })}
      </div>
      <Answers yes={props.yes ?? addWords(plans)} no={LABELS.dontAdd} onAnswer={answer} />
    </Box>
  );
}

function CategoryIn(props: {
  readonly plan: CopyPlan;
  readonly isStopped: boolean;
  readonly onChoose: (id: CategoryId | '') => void;
}) {
  const { plan, isStopped } = props;
  const isMissing = plan.needsCategory && !plan.categoryId;
  const label = plan.categoryWas ? `There’s no “${plan.categoryWas}” category here. Use` : LABELS.category;
  return (
    <Labelled
      label={label}
      hint={isMissing && !isStopped && LABELS.needsCategory}
      problem={isMissing && isStopped ? LABELS.needsCategory : undefined}
    >
      {said => (
        <Picker<CategoryId | ''>
          {...said}
          label={label}
          choices={[{ id: '', name: LABELS.chooseCategory }, ...plan.categories]}
          chosen={plan.categoryId ?? ''}
          onChoose={props.onChoose}
        />
      )}
    </Labelled>
  );
}
