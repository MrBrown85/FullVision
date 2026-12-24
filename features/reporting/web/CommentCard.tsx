import { useState } from 'react';
import type { Report, StudentComment } from '../../../data-api/reportComments.ts';
import { Card } from '../../../ui/Card.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { useCopied } from '../../../ui/useCopied.ts';
import { generate } from '../model/act.ts';
import { gapAt, partNear } from '../model/bank.ts';
import { basisSwitch } from '../model/basis.ts';
import type { CommentOnCard } from '../model/comments.ts';
import { cardOf } from '../model/comments.ts';
import { hasNoMarks } from '../model/generate.ts';
import { countRated } from '../model/habits.ts';
import { LABELS } from '../model/labels.ts';
import type { PartId } from '../model/bank.ts';
import { BasisBar } from './BasisBar.tsx';
import css from './CommentCard.module.css';
import { ApprovedChanges, HabitNote, TwinNote } from './CommentNotes.tsx';
import { CommentText } from './CommentText.tsx';
import { isUnderSheet, useKeys } from './useKeys.ts';
import { useWriting } from './writing.ts';

/** The Teacher Comment: this report's, to write, and the ones before it, to read. */
export function CommentCard(props: {
  readonly comment: StudentComment;
  readonly reports: readonly Report[];
  readonly tab: string;
  readonly onTab: (tab: string) => void;
  /** Opens the Comment Bank to put a sentence after this many. */
  readonly onBank: (part: PartId, gap: number, opener: HTMLElement) => void;
}) {
  const card = cardOf(props.comment, props.reports, props.tab);
  const { earlier, tabs, approved } = card;
  const [isAsked, setIsAsked] = useState(false);
  const beside = (
    <div className={css['beside']}>
      {tabs.length > 0 && (
        <Segments
          label={LABELS.report}
          kind="tabs"
          isSmall
          segments={tabs}
          chosen={card.chosen}
          onChoose={props.onTab}
        />
      )}
      {!earlier && <GenerateButton onNoMarks={() => setIsAsked(true)} />}
    </div>
  );
  return (
    <Card title={LABELS.teacherComment} beside={beside}>
      {approved && (
        <span className={css['approved']} title={LABELS.approvedTip}>
          {approved}
        </span>
      )}
      {earlier ? (
        <Earlier card={card} />
      ) : (
        <ThisReport approvedOn={props.comment.approvedOn} onBank={props.onBank} isAsked={isAsked} />
      )}
    </Card>
  );
}

const Earlier = ({ card }: { readonly card: CommentOnCard }) => (
  <>
    <p>{card.earlier}</p>
    <div className={css['words']}>
      {card.paragraphs.map((words, i) => (
        <p key={i}>{words}</p>
      ))}
    </div>
  </>
);

function GenerateButton({ onNoMarks }: { readonly onNoMarks: () => void }) {
  const { desk, tell } = useWriting();
  const isAgain = desk.words !== '';
  const press = () => {
    const told = generate(desk);
    if (told === 'noMarks') onNoMarks();
    else tell(told);
  };
  return (
    <button
      type="button"
      className={css[isAgain ? 'again' : 'generate']}
      title={isAgain ? LABELS.generateAgainTip : LABELS.generateTip}
      onClick={press}
    >
      {isAgain && <Icon name="again" />}
      {isAgain ? LABELS.generateAgain : LABELS.generate}
    </button>
  );
}

function ThisReport(props: {
  readonly approvedOn: string;
  /** Generate has been pressed with nothing to draft from. */
  readonly isAsked: boolean;
  readonly onBank: (part: PartId, gap: number, opener: HTMLElement) => void;
}) {
  const { desk, studentName, picked } = useWriting();
  const [caret, setCaret] = useState<number | null>(null);
  const basis = basisSwitch(desk);
  const isNothing = props.isAsked && hasNoMarks(desk.facts);
  const openBank = (opener: HTMLElement) => {
    const gap = caret === null ? desk.rows.length : gapAt(desk.rows, caret);
    setCaret(null);
    props.onBank(partNear(desk.rows, gap, picked), gap, opener);
  };
  return (
    <>
      <ApprovedChanges approvedOn={props.approvedOn} />
      {basis && <BasisBar basis={basis} />}
      <TwinNote />
      {isNothing && (
        <p role="status" className={css['none']}>
          {`No marked work for ${studentName} yet, so there is nothing to draft from. You can write the comment yourself.`}
        </p>
      )}
      <CommentText onCaret={setCaret} isNothing={isNothing} />
      {!desk.words && <p className={css['rated']}>{`${countRated(desk)} ${LABELS.habitsRated}`}</p>}
      <HabitNote />
      {desk.words && <Foot onBank={openBank} />}
    </>
  );
}

function Foot({ onBank }: { readonly onBank: (opener: HTMLElement) => void }) {
  const { words } = useWriting().desk;
  const [isCopied, copy] = useCopied(words);
  useKeys(event => {
    if (!(event.metaKey || event.ctrlKey) || !event.shiftKey || event.key.toLowerCase() !== 'c') return;
    if (isUnderSheet()) return;
    event.preventDefault();
    copy();
  });
  const count = words.length;
  return (
    <div className={css['foot']}>
      <span className={css['count']}>
        {`${count.toLocaleString('en-CA')} ${count === 1 ? 'character' : 'characters'}`}
      </span>
      <button
        type="button"
        className={css['bank']}
        title={LABELS.commentBankTip}
        onClick={event => onBank(event.currentTarget)}
      >
        <Icon name="book" />
        {LABELS.commentBank}
      </button>
      <button type="button" className={css['copy']} title={LABELS.copyTip} onClick={copy}>
        <Icon name="copy" />
        <span aria-live="polite">{isCopied ? LABELS.copied : LABELS.copy}</span>
      </button>
    </div>
  );
}
