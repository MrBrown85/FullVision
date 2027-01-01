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
import { Drawn } from './Drawn.tsx';
import { GoesTo } from './GoesTo.tsx';
import { showGroup } from './GroupMembers.tsx';
import type { Grading } from './useGrader.ts';
import { WorkChips } from './WorkChips.tsx';

/** What ⋯ holds, each only where it works. */
function actionsOf({ grading, shown, hasWords, over }: BarProps): readonly Action[] {
  const { print, unsubmit, offersLevelWords } = shown;
  const lines: readonly (Action | null)[] = [
    print && { name: print.label, icon: <Icon name="print" />, onChoose: grading.openPrint },
    offersLevelWords
      ? {
          name: LABELS.levelWords,
          icon: <Icon name="rubric" />,
          isOn: hasWords,
          onChoose: () => setLevelWords(hasWords ? 'hide' : 'show'),
        }
      : null,
    over && { name: LABELS.rubricOver, icon: <Drawn name="over" />, isOn: over.isOn, onChoose: over.onToggle },
    unsubmit && {
      name: LABELS.unsubmit,
      icon: <Drawn name="trash" />,
      isDanger: true,
      onChoose: () => grading.onUnsubmit(shown.workCell),
    },
  ];
  return lines.filter(line => line !== null);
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
  const { goTo, goStep, close } = props.grading;
  const actions = actionsOf(props);
  return (
    <header className={css['bar']}>
      <div className={css['who']}>
        <Step way="back" step={bar.previous} goStep={goStep} />
        <div className={css['whose']} data-group={bar.goesTo.length > 0 || undefined} aria-live="polite" aria-atomic>
          <p className={css['name']}>{bar.name}</p>
          {bar.count && <span className={css['count']}>{bar.count}</span>}
          {bar.goesTo.length > 0 && <GoesTo names={bar.goesTo} onMore={showGroup} />}
        </div>
        <Step way="on" step={bar.next} goStep={goStep} />
        {bar.printed && (
          <span className={css['printed']} data-changed={bar.printed.isChanged || undefined} title={bar.printed.words}>
            <Icon name="print" />
            <span>{bar.printed.words}</span>
          </span>
        )}
        {bar.needsCategory && (
          <span className={css['needs']} title={LABELS.needsCategoryTip}>
            {LABELS.needsCategory}
          </span>
        )}
        {props.shown.work && <WorkChips work={props.shown.work} onOpen={props.onOpenWork} goTo={goTo} />}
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
  const { choices, waiting, returnAll } = show;
  const on = choices.find(({ isOn }) => isOn);
  return (
    <ChoiceMenu
      label={show.spoken}
      choices={choices.map(({ show: id, label, count }) => ({ id, name: label, count }))}
      chosen={show.on}
      placement="bottom end"
      isLarge
      names={
        waiting && {
          title: waiting.title,
          names: waiting.names.map(({ studentId, name, isOpen }) => ({ id: studentId, name, isHere: isOpen })),
          onChoose: id => grading.goTo(waiting.names.find(({ studentId }) => studentId === id)?.studentId ?? null),
        }
      }
      action={
        returnAll && {
          name: returnAll.label,
          tip: returnAll.tip,
          icon: <Icon name="send" />,
          onChoose: () => grading.onReturn('returnAll'),
        }
      }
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

/** ‹ or ›. At the end it is only grey, so the keyboard isn't lost on the way there. In a run, › on the last student says what
    comes next, or Finish. */
const Step = (props: {
  readonly way: 'back' | 'on';
  readonly step: GraderStep;
  readonly goStep: Grading['goStep'];
}) => {
  const { way, step, goStep } = props;
  const isOff = !step.studentId && !step.isFinish;
  return (
    <button
      type="button"
      className={css['step']}
      data-way={way}
      data-words={(way === 'on' && (step.piece || step.isFinish)) || undefined}
      aria-label={step.label}
      aria-disabled={isOff}
      title={step.label}
      onClick={() => !isOff && goStep(step)}
    >
      {way === 'on' && (step.piece || step.isFinish) && <span>{step.label}</span>}
      {!step.isFinish && <Icon name="next" />}
    </button>
  );
};
