import { Heading } from 'react-aria-components';
import { setLevelWords } from '../../../data-api/grading.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { GraderShown } from '../model/grader.ts';
import { LABELS } from '../model/labels.ts';
import type { GraderStep } from '../model/queue.ts';
import css from './Bar.module.css';
import type { Grading } from './useGrader.ts';
import { WorkChips } from './WorkChips.tsx';

/** Whose grade it is, on what, and Done. */
export function Bar(props: { readonly grading: Grading; readonly shown: GraderShown; readonly hasWords: boolean }) {
  const { bar, offersLevelWords } = props.shown;
  const { goTo, close } = props.grading;
  const levelWords = {
    name: LABELS.levelWords,
    isOn: props.hasWords,
    onChoose: () => setLevelWords(props.hasWords ? 'hide' : 'show'),
  };
  return (
    <header className={css['bar']}>
      <div className={css['who']}>
        <Step way="back" step={bar.previous} goTo={goTo} />
        <p className={css['name']} aria-live="polite">
          {bar.name}
        </p>
        <Step way="on" step={bar.next} goTo={goTo} />
        {bar.needsCategory && (
          <span className={css['needs']} title={LABELS.needsCategoryTip}>
            {LABELS.needsCategory}
          </span>
        )}
        {props.shown.work && <WorkChips work={props.shown.work} />}
      </div>
      <div className={css['what']}>
        <Heading slot="title" className={css['title'] ?? ''}>
          {bar.title}
        </Heading>
        {bar.countsAs && <p className={css['countsAs']}>{bar.countsAs}</p>}
      </div>
      <div className={css['end']}>
        {offersLevelWords && (
          <ActionMenu label={LABELS.more} actions={[levelWords]}>
            <Icon name="more" />
          </ActionMenu>
        )}
        <button type="button" className={css['done']} onClick={close}>
          {LABELS.done}
        </button>
      </div>
    </header>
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
