import { useRef, useState } from 'react';
import type { Scale } from '../../../data-api/percentSetup.ts';
import { Card } from '../../../ui/Card.tsx';
import { LABELS } from '../model/labels.ts';
import type { PercentDraft } from '../model/percentDraft.ts';
import { setScale } from '../model/percentDraft.ts';
import type { Handle, Preset } from '../model/scale.ts';
import {
  editScale,
  handleKey,
  levelName,
  percentText,
  presetLines,
  presetScale,
  putBack,
  stepName,
  valueOf,
} from '../model/scale.ts';
import { Typed } from './ChangedNotice.tsx';
import { EditButtons } from './EditButtons.tsx';
import { Ruler } from './Ruler.tsx';
import css from './Ruler.module.css';
import parts from './Parts.module.css';
import type { Percent } from './usePercent.ts';

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Where the lock is: Edit pulses twice, or shows a still ring under Reduce Motion. */
function pointTo(edit: HTMLElement | null): void {
  const ring = 'inset 0 0 0 2px var(--active)';
  const frames = still.matches
    ? [{ boxShadow: ring }, { boxShadow: ring }]
    : [{ boxShadow: ring }, { boxShadow: 'none' }];
  edit?.animate(frames, { duration: still.matches ? 900 : 420, iterations: still.matches ? 1 : 2 });
}

interface Props {
  readonly percent: Percent;
  readonly canChange: boolean;
  readonly onCopy: () => void;
  /** What is on the ruler: the draft, or the preset pointed at. */
  readonly shown: Scale;
  readonly onPreview: (preset: Preset | null) => void;
  readonly isPreview: boolean;
  /** "Rowan Fairweather A 86%, was B 78.9%" */
  readonly effect: string;
}

/** Points and Proficiency: what each score counts as, and what a points score shows as. Locked until Edit. */
export function ScaleCard({ percent, canChange, shown, isPreview, onPreview, effect, onCopy }: Props) {
  const { draft, saved, lost } = percent;
  const [picked, setPicked] = useState<Handle | null>(null);
  const [problem, setProblem] = useState('');
  const edit = useRef<HTMLButtonElement>(null);
  const take = ({ scale, problem: why }: ReturnType<typeof editScale>) => {
    setProblem(why);
    if (draft) percent.change(setScale(draft, scale));
  };
  const pick = (handle: Handle) => {
    setProblem('');
    setPicked(picked && handleKey(picked) === handleKey(handle) ? null : handle);
  };
  const editing = draft && {
    picked,
    onPick: pick,
    onMove: (handle: Handle, to: number) => take(editScale(draft.scale, handle, String(to))),
    onBack: ({ handle }: { readonly handle: Handle }) => take(putBack(saved.scale, draft.scale, handle)),
  };
  return (
    <Card
      title={LABELS.pointsAndProficiency}
      beside={
        <EditButtons percent={percent} canChange={canChange} edit={edit}>
          <button type="button" className={parts['outline']} onClick={onCopy}>
            {LABELS.useInOthers}
          </button>
        </EditButtons>
      }
    >
      {lost && lost.scale.length > 0 && (
        <Typed says={LABELS.scaleChanged} lines={lost.scale} done={LABELS.dismiss} onDone={percent.dismiss} />
      )}
      <p className={parts['hint']}>{[LABELS.aboutScale, draft && LABELS.howToMove].filter(Boolean).join(' ')}</p>
      <Ruler {...{ shown, isPreview, editing }} saved={saved.scale} onLocked={() => pointTo(edit.current)} />
      {draft && (
        <Editor
          {...{ draft, picked, problem, effect, onPreview }}
          onType={typed => picked && take(editScale(draft.scale, picked, typed))}
          onDone={() => setPicked(null)}
          onTake={preset => take({ scale: presetScale(preset, draft.scale), problem: '' })}
        />
      )}
    </Card>
  );
}

/** The box to type in, what the draft would do, and the presets. */
function Editor(props: {
  readonly draft: PercentDraft;
  readonly picked: Handle | null;
  readonly problem: string;
  readonly effect: string;
  readonly onType: (typed: string) => void;
  readonly onDone: () => void;
  readonly onPreview: (preset: Preset | null) => void;
  readonly onTake: (preset: Preset) => void;
}) {
  const { draft, picked, problem } = props;
  return (
    <>
      <div className={css['typing']}>
        {picked && (
          <TypeBox
            key={handleKey(picked)}
            handle={picked}
            scale={draft.scale}
            problem={problem}
            onType={props.onType}
            onDone={props.onDone}
          />
        )}
        <span className={css['preview']}>{props.effect}</span>
      </div>
      {problem && (
        <p id="class-settings-scale-problem" role="alert" className={parts['problem']}>
          {problem}
        </p>
      )}
      <Presets
        scale={draft.scale}
        onPreview={props.onPreview}
        onTake={preset => {
          props.onPreview(null);
          props.onTake(preset);
        }}
      />
    </>
  );
}

/** "3+ counts as 83.3%". What isn't taken stays to be fixed. */
function TypeBox(props: {
  readonly handle: Handle;
  readonly scale: Scale;
  readonly problem: string;
  readonly onType: (typed: string) => void;
  readonly onDone: () => void;
}) {
  const { handle, scale } = props;
  const [typed, setTyped] = useState<string | null>(null);
  const isStep = 'step' in handle;
  const says = isStep ? `${stepName(handle.step)} counts as` : `${levelName(handle.level)} starts at`;
  return (
    <label>
      {says}{' '}
      <input
        className={parts['input']}
        type="number"
        min={isStep ? 0 : 1}
        max={isStep ? 100 : 99}
        step={isStep ? 0.1 : 1}
        aria-invalid={props.problem !== ''}
        aria-describedby={props.problem ? 'class-settings-scale-problem' : undefined}
        value={typed ?? percentText(valueOf(scale, handle))}
        onChange={event => {
          setTyped(event.target.value);
          props.onType(event.target.value);
        }}
        onBlur={() => !props.problem && setTyped(null)}
        onKeyDown={event => event.key === 'Escape' && props.onDone()}
      />{' '}
      %
    </label>
  );
}

const Presets = (props: {
  readonly scale: Scale;
  readonly onPreview: (preset: Preset | null) => void;
  readonly onTake: (preset: Preset) => void;
}) => (
  <div className={css['presets']}>
    {presetLines(props.scale).flatMap(({ id, name, about }) => [
      <button
        key={id}
        type="button"
        className={parts['outline']}
        onPointerEnter={() => props.onPreview(id)}
        onPointerLeave={() => props.onPreview(null)}
        onFocus={() => props.onPreview(id)}
        onBlur={() => props.onPreview(null)}
        onClick={() => props.onTake(id)}
      >
        {name}
      </button>,
      <p key={`${id}-about`} className={parts['hint']}>
        {about}
      </p>,
    ])}
  </div>
);
