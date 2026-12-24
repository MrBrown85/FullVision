import type { ComponentProps, ReactNode, Ref } from 'react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import { LONGEST_KEPT } from '../../../data-api/keptComments.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { boxTicked, levelPicked, plusMinusPicked, rowCommentLeft } from '../model/act.ts';
import type { GraderCard } from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import { lastTime } from '../model/offers.ts';
import css from './Cards.module.css';
import { CommentBox } from './CommentBox.tsx';
import { LevelPick } from './LevelPick.tsx';
import { OfferedBox } from './OfferedBox.tsx';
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

/** A rubric's criterion: its levels, and what the rubric says at each or the boxes to tick for it. */
function Criterion(props: CardProps) {
  const { shown, card, hasWords } = props;
  const [isOpen, setOpen] = useState(shown.checklistsOpen);
  const { checklist } = card;
  const [comment] = card.comments;
  const { isCommenting, toggleComment, commentBox } = useCommenting(shown.cell.studentId);
  return (
    <Card name={card.name} look="card">
      <div className={css['top']}>
        <h3 className={css['name']}>{card.name}</h3>
        {checklist && (
          <Toggle aria-label={checklist.spoken} aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
            <Icon name="check" />
            {checklist.text}
          </Toggle>
        )}
        {comment && (
          <Toggle
            aria-label={comment.spoken}
            aria-expanded={isCommenting}
            data-marked={Boolean(comment.text) || undefined}
            disabled={shown.isLocked}
            onClick={toggleComment}
          >
            {comment.label}
          </Toggle>
        )}
      </div>
      <Levels {...props} />
      <Was card={card} />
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
      <Comments {...props} ref={commentBox} isClosed={!isCommenting} onOpen={toggleComment} />
    </Card>
  );
}

interface CommentsProps extends CardProps {
  readonly ref?: Ref<HTMLDivElement>;
  /** The words alone, to read. A press opens their box. */
  readonly isClosed?: boolean;
  readonly onOpen?: () => void;
}

/** The comments on a row, and a line for one student of the group. */
function Comments({ grading, shown, card, ref, isClosed, onOpen }: CommentsProps) {
  const { comments, ownLine } = card;
  const boxes = isClosed ? [] : comments;
  const said = isClosed && comments[0]?.text;
  return (
    <div ref={ref} className={css['comments']}>
      {said && (
        <button type="button" className={css['said']} disabled={shown.isLocked} onClick={onOpen}>
          {said}
        </button>
      )}
      {boxes.map(comment => (
        // Afresh for each student: a box's own Undo must not bring back what was typed for the last one.
        <Comment
          key={shown.cell.studentId + comment.which}
          grading={grading}
          shown={shown}
          card={card}
          comment={comment}
        />
      ))}
      {ownLine && (
        <p className={css['own']}>
          <b>{ownLine.label}</b> {ownLine.text}
        </p>
      )}
    </div>
  );
}

interface CommentProps extends Pick<CardProps, 'grading' | 'shown' | 'card'> {
  readonly comment: GraderCard['comments'][number];
}

/** One comment's box. A criterion's own comment has its offers too, and holds as many letters as a kept one. */
function Comment({ grading, shown, card, comment }: CommentProps) {
  const { rowId, isCommentClosed } = card;
  const { which, label, spoken, placeholder, text } = comment;
  const save = grading.saveTo((cell, typed) => rowCommentLeft(cell, rowId, which, typed));
  const box = grading.typed.boxOf(`${rowId} ${which}`, text, save);
  const attributes = { placeholder, 'aria-label': spoken, disabled: shown.isLocked };
  if (!isCommentClosed)
    return (
      <label className={css['comment']}>
        {label}
        <CommentBox box={box} {...attributes} />
      </label>
    );
  const last = lastTime(shown.cell, rowId);
  return (
    <div className={css['offered']}>
      {last && (
        <p className={css['last']} title={last.words}>
          <b>{last.label}</b> {last.words}
        </p>
      )}
      <OfferedBox
        box={box}
        attributes={{ ...attributes, maxLength: LONGEST_KEPT }}
        grading={grading}
        cell={shown.cell}
        rowId={rowId}
        save={save}
        hasOffers={!shown.isLocked}
      />
    </div>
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
        <Was card={props.card} />
        <Comments {...props} />
      </div>
    </Card>
  );
}
