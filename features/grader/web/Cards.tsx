import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import { boxTicked, levelPicked, plusMinusPicked } from '../model/act.ts';
import type { GraderCard } from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import css from './Cards.module.css';
import { LevelPick } from './LevelPick.tsx';
import { useShortNames } from './useSize.ts';
import type { WorkProps } from './Work.tsx';

/** One for each criterion or competency. */
export function Cards(props: WorkProps) {
  const { kind, cards } = props.shown;
  const list = useRef<HTMLDivElement>(null);
  useShortNames(list);
  const Kind = kind === 'singlePoint' || kind === 'competencies' ? Competency : Criterion;
  return (
    <div ref={list} className={css['cards']}>
      {cards.map(card => (
        <Kind key={card.rowId} {...props} card={card} />
      ))}
    </div>
  );
}

type CardProps = WorkProps & { readonly card: GraderCard };

const Card = (props: { readonly name: string; readonly look: string; readonly children: ReactNode }) => (
  <div role="group" aria-label={props.name} tabIndex={-1} className={css[props.look]} data-keys="card">
    {props.children}
  </div>
);

function Levels({ grading, shown, card }: CardProps) {
  const { tell } = grading;
  return (
    <LevelPick
      studentId={shown.cell.studentId}
      card={card}
      isLocked={shown.isLocked}
      onPick={key => tell(levelPicked(shown.cell, card.rowId, key))}
      onSign={sign => tell(plusMinusPicked(shown.cell, card.rowId, sign))}
    />
  );
}

/** A rubric's criterion: its levels, and what the rubric says at each or the boxes to tick for it. */
function Criterion(props: CardProps) {
  const { shown, card, hasWords } = props;
  const [isOpen, setOpen] = useState(shown.checklistsOpen);
  const { checklist } = card;
  return (
    <Card name={card.name} look="card">
      <div className={css['top']}>
        <h3 className={css['name']}>{card.name}</h3>
        {checklist && (
          <button
            type="button"
            className={css['checklist']}
            aria-label={checklist.spoken}
            aria-expanded={isOpen}
            onClick={() => setOpen(!isOpen)}
          >
            <Icon name="check" />
            {checklist.text}
          </button>
        )}
      </div>
      <Levels {...props} />
      {hasWords && (
        <div className={css['words']}>
          {card.levels.map(({ key, words, isChosen }) => (
            <p key={key} data-chosen={isChosen || undefined}>
              {words}
            </p>
          ))}
        </div>
      )}
      {checklist && isOpen && <Checks {...props} />}
    </Card>
  );
}

/** The boxes to tick, under the level each is for. */
function Checks({ grading, shown, card, width }: CardProps) {
  const isNarrow = width < shown.checklistWidth;
  const levels = isNarrow ? card.levels.filter(({ checks }) => checks.length) : card.levels;
  return (
    <div className={css['checks']} data-narrow={isNarrow || undefined}>
      {levels.map(({ key, name, checks }) => (
        <div key={key} role="group" aria-label={name}>
          {isNarrow && <p className={css['level']}>{name}</p>}
          {checks.map(({ id, words, isTicked }) => (
            <label key={id} className={css['check']}>
              <input
                type="checkbox"
                data-keys="check"
                checked={isTicked}
                disabled={shown.isLocked}
                onChange={() => grading.tell(boxTicked(shown.cell, card.rowId, id, !isTicked))}
              />
              {words}
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A competency, or a single-point rubric's standard: what it asks at the left, its levels at the right. */
function Competency(props: CardProps) {
  const { name, codes, words, isNotScored } = props.card;
  return (
    <Card name={name} look="competency">
      <div className={css['asks']}>
        <h3 className={css['name']}>
          {name}
          {codes.map(code => (
            <span key={code} className={css['code']}>
              {code}
            </span>
          ))}
          <span className={css['notScored']} data-hidden={!isNotScored || undefined}>
            {LABELS.notScored}
          </span>
        </h3>
        {props.shown.kind === 'singlePoint' && <p className={css['standard']}>{LABELS.standard}</p>}
        <p className={css['about']}>{words}</p>
      </div>
      <div className={css['pick']}>
        <Levels {...props} />
      </div>
    </Card>
  );
}
