import type { KeyboardEvent, ReactNode, Ref } from 'react';
import type { WorkFit } from '../../../../data-api/workView.ts';
import { ChoiceMenu } from '../../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { LABELS } from '../../model/labels.ts';
import { useSlide } from '../../../../ui/useSlide.ts';
import { FIT_NAMES, fitNow, fitsFor, zoomChoices, zoomOn, zoomStep } from '../../model/view.ts';
import type { DrawnName } from '../Drawn.tsx';
import { Drawn } from '../Drawn.tsx';
import type { Look } from './useLook.ts';
import css from './WorkBar.module.css';

const FIT_ICONS: Readonly<Record<WorkFit, DrawnName>> = { width: 'fitWidth', page: 'fitPage', all: 'fitAll' };

/** Home and End go to a tool bar's ends. ← and → still change the student. */
export function toEnds(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Home' && event.key !== 'End') return;
  const buttons = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)');
  event.preventDefault();
  buttons[event.key === 'Home' ? 0 : buttons.length - 1]?.focus();
}

export interface WorkBarProps {
  readonly ref: Ref<HTMLDivElement>;
  readonly look: Look;
  readonly pages: number;
  /** Null in Side by Side, where each page has its own, and where there is no photo to turn. */
  readonly onRotate: (() => void) | null;
  /** − (-1), + (1), or a choice from the zoom's menu. */
  readonly onStep: (way: -1 | 1) => void;
  readonly onZoom: (choice: string) => void;
  /** Before the fits, and after Rotate. */
  readonly before?: ReactNode;
  readonly children?: ReactNode;
}

/** The tool bar over the work: how it fits, the zoom and Rotate, then what can be done on it. */
export function WorkBar(props: WorkBarProps) {
  const { onRotate } = props;
  return (
    <div
      ref={props.ref}
      role="toolbar"
      tabIndex={-1}
      aria-label={LABELS.workTools}
      className={css['bar']}
      onKeyDown={toEnds}
    >
      {props.before}
      <Fits {...props} />
      <Zoom {...props} />
      {onRotate && (
        <button
          type="button"
          className={css['round']}
          aria-label={LABELS.rotate}
          title={LABELS.rotate}
          onClick={onRotate}
        >
          <Drawn name="rotate" size={16} />
        </button>
      )}
      {props.children}
    </div>
  );
}

function Fits({ look, pages, onZoom }: WorkBarProps) {
  const now = fitNow(look.view.fit, pages);
  const { pill } = useSlide(now, 'fit');
  return (
    <div role="group" aria-label={LABELS.fit} className={css['track']}>
      {fitsFor(pages).map(each => (
        <button
          key={each}
          type="button"
          className={css['fit']}
          aria-pressed={each === now}
          aria-label={FIT_NAMES[each]}
          title={FIT_NAMES[each]}
          onClick={() => onZoom(each)}
        >
          {each === now && <span ref={pill} className={css['pill']} />}
          <Drawn name={FIT_ICONS[each]} />
          <span className={css['words']}>{FIT_NAMES[each]}</span>
        </button>
      ))}
    </div>
  );
}

function Zoom({ look, pages, onStep, onZoom }: WorkBarProps) {
  const { zoom, fit } = look.view;
  return (
    <div role="group" aria-label={LABELS.zoom} className={css['track']}>
      <Step name="minus" label={LABELS.zoomOut} isOff={!zoomStep(zoom, -1)} onPress={() => onStep(-1)} />
      <ChoiceMenu
        label={`${LABELS.zoom}: ${zoom}%`}
        choices={zoomChoices(zoom, pages)}
        chosen={zoomOn(fitNow(fit, pages), zoom)}
        placement="bottom start"
        onChoose={onZoom}
      >
        <span className={css['percent']}>{zoom}%</span>
        <Icon name="chevron" />
      </ChoiceMenu>
      <Step name="plus" label={LABELS.zoomIn} isOff={!zoomStep(zoom, 1)} onPress={() => onStep(1)} />
    </div>
  );
}

/** At its end it is only grey: a disabled one would lose the keyboard. */
const Step = (props: {
  readonly name: DrawnName;
  readonly label: string;
  readonly isOff: boolean;
  readonly onPress: () => void;
}) => (
  <button
    type="button"
    className={css['step']}
    aria-label={props.label}
    title={props.label}
    aria-disabled={props.isOff}
    onClick={() => !props.isOff && props.onPress()}
  >
    <Drawn name={props.name} />
  </button>
);
