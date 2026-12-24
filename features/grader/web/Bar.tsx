import { Heading } from 'react-aria-components';
import { setLevelWords } from '../../../data-api/grading.ts';
import type { Action } from '../../../ui/ActionMenu.tsx';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { GraderShown } from '../model/grader.ts';
import { LABELS } from '../model/labels.ts';
import type { GraderStep } from '../model/queue.ts';
import css from './Bar.module.css';
import type { Grading } from './useGrader.ts';
import { WorkChips } from './WorkChips.tsx';

/** What ⋯ holds, each only where it works. */
function actionsOf({ shown, hasWords, over }: BarProps): readonly Action[] {
  return [
    ...(shown.offersLevelWords
      ? [{ name: LABELS.levelWords, isOn: hasWords, onChoose: () => setLevelWords(hasWords ? 'hide' : 'show') }]
      : []),
    ...(over ? [{ name: LABELS.rubricOver, isOn: over.isOn, onChoose: over.onToggle }] : []),
  ];
}

interface BarProps {
  readonly grading: Grading;
  readonly shown: GraderShown;
  readonly hasWords: boolean;
  /** Where work is in and has no half of the page: the class's list came after the page opened. */
  readonly onOpenWork: (() => void) | undefined;
  /** Rubric Over the Work. Null with no work beside it, or one above the other. */
  readonly over: { readonly isOn: boolean; readonly onToggle: () => void } | null;
}

/** Whose grade it is, on what, and Done. */
export function Bar(props: BarProps) {
  const { bar, show } = props.shown;
  const { goTo, close } = props.grading;
  const actions = actionsOf(props);
  return (
    <header className={css['bar']}>
      <div className={css['who']}>
        <Step way="back" step={bar.previous} goTo={goTo} />
        <div className={css['whose']} aria-live="polite" aria-atomic>
          <p className={css['name']}>{bar.name}</p>
          {bar.count && <span className={css['count']}>{bar.count}</span>}
        </div>
        <Step way="on" step={bar.next} goTo={goTo} />
        {bar.needsCategory && (
          <span className={css['needs']} title={LABELS.needsCategoryTip}>
            {LABELS.needsCategory}
          </span>
        )}
        {props.shown.work && <WorkChips work={props.shown.work} onOpen={props.onOpenWork} />}
      </div>
      <div className={css['what']}>
        <Heading slot="title" className={css['title'] ?? ''}>
          {bar.title}
        </Heading>
        {bar.countsAs && <p className={css['countsAs']}>{bar.countsAs}</p>}
      </div>
      <div className={css['end']}>
        {show && <Show grading={props.grading} show={show} />}
        {actions.length > 0 && (
          <ActionMenu label={LABELS.more} actions={actions}>
            <Icon name="more" />
          </ActionMenu>
        )}
        <button type="button" className={css['done']} data-grey={bar.isDoneGrey || undefined} onClick={close}>
          {LABELS.done}
        </button>
      </div>
    </header>
  );
}

/** Whose grades ‹ and › go through, and Return N Graded. */
function Show({ grading, show }: { readonly grading: Grading; readonly show: NonNullable<GraderShown['show']> }) {
  const { choices, returnAll } = show;
  const on = choices.find(({ isOn }) => isOn);
  return (
    <ChoiceMenu
      label={show.spoken}
      choices={choices.map(({ show: id, label, count }) => ({ id, name: label, count }))}
      chosen={show.on}
      placement="bottom end"
      isLarge
      action={returnAll && { name: returnAll.label, tip: returnAll.tip, onChoose: () => grading.onReturn('returnAll') }}
      onChoose={id => {
        const choice = choices.find(each => each.show === id);
        if (choice) grading.goTo(choice.opens, id);
      }}
    >
      {on?.label} {on?.count}
      <Icon name="chevron" />
    </ChoiceMenu>
  );
}

/** ‹ or ›. At the end it is only grey, so the keyboard isn't lost on the way there. */
const Step = (props: { readonly way: 'back' | 'on'; readonly step: GraderStep; readonly goTo: Grading['goTo'] }) => (
  <button
    type="button"
    className={css['step']}
    data-way={props.way}
    aria-label={props.step.label}
    aria-disabled={!props.step.studentId}
    title={props.step.label}
    onClick={() => props.goTo(props.step.studentId)}
  >
    <Icon name="next" />
  </button>
);
