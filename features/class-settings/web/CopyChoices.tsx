import type { ReactNode } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import type { SetupPart } from '../../../data-api/copySetup.ts';
import { readSetupToCopy } from '../../../data-api/copySetup.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Scale } from '../../../data-api/percentSetup.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Switch } from '../../../ui/Switch.tsx';
import { partLines } from '../model/copySetup.ts';
import { LABELS } from '../model/labels.ts';
import { markersOf } from '../model/scale.ts';
import css from './CopySetup.module.css';
import parts from './Parts.module.css';
import { useRead } from './useRead.ts';

interface Props {
  readonly classId: ClassId;
  readonly classes: readonly { readonly id: ClassId; readonly name: string }[];
  readonly way: 'to' | 'from';
  readonly into: readonly ClassId[];
  readonly source: ClassId;
  /** The class copied from. */
  readonly from: ClassId;
  readonly chosen: readonly SetupPart[];
  readonly onInto: (into: readonly ClassId[]) => void;
  readonly onSource: (source: ClassId) => void;
  readonly onParts: (chosen: readonly SetupPart[]) => void;
}

const flip = <T,>(all: readonly T[], one: T, isOn: boolean): readonly T[] =>
  isOn ? [...all, one] : all.filter(each => each !== one);

/** Which classes, and what of the setup. */
export function CopyChoices(props: Props) {
  const { classId, classes, way, into, source, from, chosen } = props;
  const name = useDoor(() => readClass(classId)?.name ?? '');
  const lines = useRead(() => partLines(from));
  return (
    <>
      <span className={parts['label']}>{way === 'to' ? `Copy ${name}’s Setup Into` : `Import Into ${name} From`}</span>
      <div className={css['rows']}>
        {classes.map(each =>
          way === 'to' ? (
            <Line key={each.id} name={each.name} isOn={into.includes(each.id)} picture={<Markers classId={each.id} />}>
              <Switch
                label={each.name}
                isOn={into.includes(each.id)}
                onChange={isOn => props.onInto(flip(into, each.id, isOn))}
              />
            </Line>
          ) : (
            <Line key={each.id} name={each.name} isOn={source === each.id} picture={<Markers classId={each.id} />}>
              <input
                type="radio"
                name="copy-setup-from"
                aria-label={each.name}
                checked={source === each.id}
                onChange={() => props.onSource(each.id)}
              />
            </Line>
          ),
        )}
      </div>
      <span className={parts['label']}>{LABELS.whatToCopy}</span>
      <div className={css['rows']}>
        {lines.map(({ id, name: part, value, isOff }) => {
          const isOn = chosen.includes(id) && !isOff;
          const picture = id === 'gradingScale' && <Markers classId={from} />;
          return (
            <Line key={id} name={part} value={value} isOn={isOn} picture={picture}>
              <Switch label={part} isOn={isOn} isOff={isOff} onChange={on => props.onParts(flip(chosen, id, on))} />
            </Line>
          );
        })}
      </div>
    </>
  );
}

const Line = (props: {
  readonly name: string;
  readonly value?: string;
  readonly isOn: boolean;
  readonly picture: ReactNode;
  readonly children: ReactNode;
}) => (
  <div className={css['line']} data-on={props.isOn || undefined}>
    <div className={css['words']}>
      <strong>{props.name}</strong>
      {props.value && <span>{props.value}</span>}
    </div>
    {props.picture}
    {props.children}
  </div>
);

function Markers({ classId }: { readonly classId: ClassId }) {
  const { scale } = useDoor(() => readSetupToCopy(classId));
  return <Picture scale={scale} />;
}

/** Decoration: the class's name is beside it. */
export function Picture({ scale }: { readonly scale: Scale }) {
  const cuts = [0, ...scale.starts, 100];
  return (
    <span className={css['picture']} aria-hidden="true">
      {[1, 2, 3, 4].map(level => (
        <span key={level} data-level={level} style={{ width: `${(cuts[level] ?? 0) - (cuts[level - 1] ?? 0)}%` }} />
      ))}
      {markersOf(scale).map(({ step, percent }) => (
        <i key={step} style={{ left: `${percent}%` }} />
      ))}
    </span>
  );
}
