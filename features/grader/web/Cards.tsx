import type { ComponentProps, ReactNode } from 'react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { plusMinusPicked } from '../model/act.ts';
import type { GraderCard } from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import { MomentChip } from './audio/MomentChip.tsx';
import { Checks } from './CardChecks.tsx';
import { Comments, hasWords, MemberComments } from './CardComments.tsx';
import css from './Cards.module.css';
import { Drawn } from './Drawn.tsx';
import { LevelPick } from './LevelPick.tsx';
import { MemberLines } from './MemberLines.tsx';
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
      {cards.map(card => {
        const cell = { ...props.shown.cell, studentId: card.own?.savesFor ?? props.shown.cell.studentId };
        return <Kind key={card.rowId} {...props} card={card} cell={cell} isLocked={props.shown.isLocked} />;
      })}
    </div>
  );
}

export interface CardProps extends WorkProps {
  readonly card: GraderCard;
  /** Whose mark is on it: the grade that is open, or on a row it isn't read from, another's still with the group. */
  readonly cell: Cell;
  readonly isLocked: boolean;
}

const Card = (props: { readonly name: string; readonly look: string; readonly children: ReactNode }) => (
  <div role="group" aria-label={props.name} tabIndex={-1} className={css[props.look]} data-keys="card">
    {props.children}
  </div>
);

/** The levels, and under them a line for each student graded there on their own. */
function Levels({ grading, shown, card, cell, isLocked }: CardProps) {
  const { tell } = grading;
  const { own } = card;
  return (
    <>
      {own?.label && <p className={css['for']}>{own.label}</p>}
      {own?.allApart && <p className={css['for']}>{own.allApart}</p>}
      {(!own || own.savesFor) && (
        <LevelPick
          studentId={cell.studentId}
          card={card}
          isLocked={isLocked}
          onPick={key => grading.pickLevel(cell, card, key)}
          onSign={sign => tell(plusMinusPicked(cell, card.rowId, sign))}
        />
      )}
      {own && <MemberLines grading={grading} cell={shown.cell} rowId={card.rowId} own={own} />}
    </>
  );
}

/** A group's row: who can be taken apart on it. */
const Apart = ({ grading, card }: Pick<CardProps, 'grading' | 'card'>) =>
  card.own &&
  card.own.offers.length > 0 && (
    <ActionMenu
      label={`${LABELS.more}: ${card.name}`}
      actions={card.own.offers.map(({ studentId, label }) => ({
        name: label,
        onChoose: () => grading.apartOnRow(studentId, card.rowId),
      }))}
    >
      <Icon name="more" />
    </ActionMenu>
  );

/** What it was on the first try. */
const Was = ({ card: { was } }: Pick<CardProps, 'card'>) =>
  was && (
    <div className={css['was']}>
      <p>{was.words}</p>
      {was.isToPick && <p>{LABELS.pickNew}</p>}
    </div>
  );

const Toggle = (props: ComponentProps<'button'>) => <button type="button" className={css['toggle']} {...props} />;

/** A criterion's comment, open for this student only, with the cursor after its words. */
function useCommenting(studentId: StudentId) {
  const [openFor, setOpenFor] = useState<StudentId | null>(null);
  const isCommenting = openFor === studentId;
  const commentBox = useRef<HTMLDivElement>(null);
  const toggleComment = () => {
    flushSync(() => setOpenFor(isCommenting ? null : studentId));
    const box = commentBox.current?.querySelector('textarea');
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  };
  return { isCommenting, toggleComment, commentBox };
}

/** Checklist and Comment, which open what is under the levels, and ⋯ on a group's row. */
function Buttons(props: CardProps & { readonly isTicking: boolean; readonly isCommenting: boolean } & Presses) {
  const { card, isTicking, isCommenting } = props;
  const { checklist, own } = card;
  const [comment] = card.comments;
  const isMarked = own?.savesFor === null ? own.lines.some(line => hasWords(line.card)) : Boolean(comment?.text);
  return (
    <>
      <MomentChip session={props.grading.listening} rowId={card.rowId} />
      {checklist && (
        <Toggle
          aria-label={checklist.spoken}
          aria-expanded={isTicking}
          data-marked={isTicking || undefined}
          onClick={props.onChecks}
        >
          <Icon name="check" />
          {checklist.text}
        </Toggle>
      )}
      {comment && (
        <Toggle
          aria-label={comment.spoken}
          aria-expanded={isCommenting}
          data-marked={isMarked || undefined}
          disabled={props.isLocked}
          onClick={props.onComment}
        >
          <Drawn name="note" size={12} />
          {comment.label}
        </Toggle>
      )}
      <Apart {...props} />
    </>
  );
}

interface Presses {
  readonly onChecks: () => void;
  readonly onComment: () => void;
}

/** A rubric's criterion: its levels, and what the rubric says at each or the boxes to tick for it. */
function Criterion(props: CardProps) {
  const { shown, card } = props;
  const [isTicking, setTicking] = useState(shown.checklistsOpen);
  const { isCommenting, toggleComment, commentBox } = useCommenting(shown.cell.studentId);
  const isGroups = !card.own || card.own.savesFor !== null;
  return (
    <Card name={card.name} look="card">
      <div className={css['top']} data-checks={card.checklist ? '' : undefined}>
        <h3 className={css['name']}>{card.name}</h3>
        <Buttons
          {...{ ...props, isTicking, isCommenting }}
          onChecks={() => setTicking(!isTicking)}
          onComment={toggleComment}
        />
      </div>
      <Levels {...props} />
      <Was card={card} />
      {props.hasWords && (
        <div className={css['words']}>
          {card.levels.map(({ key, words, isChosen }) => (
            <p key={key} data-chosen={isChosen || undefined} data-words={words}>
              <span>{words}</span>
            </p>
          ))}
        </div>
      )}
      {card.checklist && isTicking && isGroups && <Checks {...props} />}
      {isGroups && <Comments {...props} ref={commentBox} isClosed={!isCommenting} onOpen={toggleComment} />}
      <TheirOwn {...props} isTicking={isTicking} isCommenting={isCommenting} />
    </Card>
  );
}

/** What is under the lines of the students graded on a row on their own: their checklists and their comments. On a row
    graded for each, the checklist is of whoever's pages show. */
function TheirOwn(props: CardProps & { readonly isTicking: boolean; readonly isCommenting: boolean }) {
  const { own } = props.card;
  if (!own) return null;
  const [first, ...others] = own.lines;
  const one = own.lines.find(({ isShown }) => isShown) ?? first;
  const ticking = own.isEach ? (one ? [one] : []) : first ? [first, ...others] : [];
  const talking = own.lines.filter(line => props.isCommenting || (!own.isEach && hasWords(line.card)));
  return (
    <>
      {props.isTicking &&
        ticking.map(({ studentId, checklistName, card, isLocked }) =>
          card.checklist ? (
            <div key={studentId} data-member={studentId}>
              <p className={css['for']}>{checklistName}</p>
              <Checks {...props} card={card} cell={{ ...props.cell, studentId }} isLocked={isLocked} />
            </div>
          ) : null,
        )}
      {talking.map(line => (
        <MemberComments key={line.studentId} grading={props.grading} line={line} />
      ))}
    </>
  );
}

/** A competency, or a single-point rubric's standard: what it asks at the left, its levels at the right. */
function Competency(props: CardProps) {
  const { name, codes, words, isNotScored, own } = props.card;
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
        <Was card={props.card} />
        {(!own || own.savesFor) && <Comments {...props} />}
        {own?.lines.map(line => (
          <MemberComments key={line.studentId} grading={props.grading} line={line} />
        ))}
        <Apart {...props} />
      </div>
    </Card>
  );
}
