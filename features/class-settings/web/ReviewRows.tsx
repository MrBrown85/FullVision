import type { ReactNode } from 'react';
import type { ClassCompetency } from '../../../data-api/classMap.ts';
import { readScoredOn } from '../../../data-api/classMap.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewCompetency } from '../../../data-api/mapChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import type { Review } from '../model/relink.ts';
import { pickChanged, pickMine, pickReplaced, tickAdd } from '../model/relink.ts';
import { iCanSaid, mineSaid, replacedSaid, scoresSaidOn } from '../model/relinkWords.ts';
import css from './Review.module.css';

interface Props {
  readonly review: Review;
  readonly onChange: (review: Review) => void;
}

const Group = (props: { readonly title: string; readonly count: number; readonly children: ReactNode }) =>
  props.count > 0 && (
    <Card title={`${props.title} (${props.count})`}>
      <div>{props.children}</div>
    </Card>
  );

const Words = ({ name, children }: { readonly name: string; readonly children?: ReactNode }) => (
  <span className={css['words']}>
    <strong>{name}</strong>
    {children}
  </span>
);

/** "Has scores in 3 assessments. Scores stay either way." */
function Scores({ classId, mine }: { readonly classId: ClassId; readonly mine: ClassCompetency }) {
  const count = useDoor(() => readScoredOn(classId, mine.id));
  return (
    <span>
      {scoresSaidOn(count)} {count > 0 && LABELS.scoresStay}
    </span>
  );
}

export const Added = ({ review, onChange }: Props) => (
  <Group title={review.courses ? LABELS.notInClass : LABELS.inFileOnly} count={review.add.length}>
    {review.add.map(one => {
      const { incoming, removed, isOn } = one;
      const { code, name, words, iCan } = removed ?? incoming;
      return (
        <label key={removed?.id ?? `${code}|${name}|${words}`} className={css['row']}>
          <input type="checkbox" checked={isOn} onChange={() => onChange(tickAdd(review, one))} />
          <span className={css['code']}>{code}</span>
          <Words name={name || words}>
            <span>
              {removed ? `${LABELS.removedEarlier} ${iCanSaid(iCan.length)}.` : words || iCanSaid(iCan.length)}
            </span>
          </Words>
          <span>{removed ? LABELS.addBack : LABELS.add}</span>
        </label>
      );
    })}
  </Group>
);

/** Keep Mine, chosen, or the incoming version. */
function Choice(props: {
  readonly classId: ClassId;
  readonly mine: ClassCompetency;
  readonly takesTheirs: boolean;
  readonly mineWords: ReactNode;
  readonly theirsName: string;
  readonly theirsWords: ReactNode;
  readonly onPick: (takesTheirs: boolean) => void;
}) {
  const { classId, mine, takesTheirs, onPick } = props;
  const option = (isTheirs: boolean, name: string, words: ReactNode) => (
    <label className={css['option']}>
      <input
        type="radio"
        name={`review-${mine.id}`}
        checked={takesTheirs === isTheirs}
        onChange={() => onPick(isTheirs)}
      />
      <Words name={name}>{words}</Words>
    </label>
  );
  return (
    <div className={css['row']} role="radiogroup" aria-label={mine.name}>
      <span />
      <span className={css['code']}>{mine.code}</span>
      <Words name={mine.name}>
        <Scores classId={classId} mine={mine} />
      </Words>
      <div className={css['options']}>
        {option(false, LABELS.keepMine, props.mineWords)}
        {option(true, props.theirsName, props.theirsWords)}
      </div>
    </div>
  );
}

const Incoming = ({ code, name, words }: NewCompetency) => (
  <span>
    {code} {name || words}
    {name && words && `: ${words}`}
  </span>
);

export const Changed = ({ review, onChange }: Props) => (
  <Group title={LABELS.youChanged} count={review.changed.length}>
    {review.changed.map(one => (
      <Choice
        key={one.mine.id}
        classId={review.classId}
        mine={one.mine}
        takesTheirs={one.takesTheirs}
        mineWords={<span>{mineSaid(one)}</span>}
        theirsName={review.courses ? LABELS.useCurriculum : LABELS.useFile}
        theirsWords={
          <>
            <Incoming {...one.incoming} />
            <span>{iCanSaid(one.incoming.iCan.length)}</span>
          </>
        }
        onPick={takesTheirs => onChange(pickChanged(review, one, takesTheirs))}
      />
    ))}
  </Group>
);

export const Replaced = ({ review, onChange }: Props) => (
  <Group title={LABELS.replacedInCurriculum} count={review.replaced.length}>
    {review.replaced.map(one => (
      <Choice
        key={one.mine.id}
        classId={review.classId}
        mine={one.mine}
        takesTheirs={one.takesTheirs}
        mineWords={<span>{one.mine.words}</span>}
        theirsName={one.incoming.length > 1 ? LABELS.addCurriculum : LABELS.useCurriculum}
        theirsWords={
          <>
            <span>{replacedSaid(review, one)}</span>
            {one.incoming.map(each => (
              <Incoming key={each.bankId} {...each} />
            ))}
          </>
        }
        onPick={takesTheirs => onChange(pickReplaced(review, one, takesTheirs))}
      />
    ))}
  </Group>
);

const KEEPS = [
  { id: 'keep', name: LABELS.keep },
  { id: 'remove', name: LABELS.remove },
] as const;

export const OnlyMine = ({ review, onChange }: Props) => (
  <Group title={LABELS.onlyInClass} count={review.onlyMine.length}>
    {review.onlyMine.map(one => {
      const { mine, isRemoved } = one;
      const why = review.courses ? (mine.source ? LABELS.notInCurriculum : LABELS.yourOwn) : LABELS.notInFile;
      return (
        <div key={mine.id} className={css['row']}>
          <span />
          <span className={css['code']}>{mine.code}</span>
          <Words name={mine.name}>
            <span>{why}</span>
            <Scores classId={review.classId} mine={mine} />
          </Words>
          <Segments
            label={mine.name}
            kind="toggles"
            segments={KEEPS}
            chosen={isRemoved ? 'remove' : 'keep'}
            onChoose={id => onChange(pickMine(review, one, id === 'remove'))}
          />
        </div>
      );
    })}
  </Group>
);
