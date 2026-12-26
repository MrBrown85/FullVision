import type { ReactNode } from 'react';
import { readStudents } from '../../../data-api/students.ts';
import { useEffect, useRef } from 'react';
import { askForSentWork } from '../../../data-api/classAssignments.ts';
import { assignDrafts } from '../../../data-api/drafts.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { WorkCard } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import { pressCard, pressCategory } from '../model/asked.ts';
import { readRecordingShown, toListenTo } from '../model/recording.ts';
import { cardReturned, readCardReturn } from '../model/returning.ts';
import css from './AssignmentCard.module.css';
import { CardChip } from './CardChip.tsx';
import { CardMenu } from './CardMenu.tsx';
import { CardGrading } from './grading/CardGrading.tsx';
import { usePage } from './pageContext.ts';
import { useDeck } from './recording/useDeck.ts';
import { useFold } from './useFold.ts';

/** One piece of work: what it is, when, and how its marking stands. Its title opens it. */
export function AssignmentCard(props: {
  readonly card: WorkCard;
  /** h3 in a module's folder, h2 in a class with none. */
  readonly Title: 'h2' | 'h3';
  /** What it is dragged by. */
  readonly grip: ReactNode;
  /** A link opened it: its top is brought into view. */
  readonly isAsked: boolean;
}) {
  const { card, Title } = props;
  const { classId, change } = usePage();
  const whole = useRef<HTMLElement>(null);
  const { isAsked } = props;
  useEffect(() => {
    if (isAsked) whole.current?.scrollIntoView({ block: 'start' });
  }, [isAsked]);
  const press = useFold(whole, card.isOpen, () => {
    change(was => pressCard(was, card.id));
    askForSentWork(classId).catch(reportError);
  });
  return (
    <article
      ref={whole}
      className={css['card']}
      data-draft={card.isDraft || undefined}
      data-open={card.isOpen || undefined}
      aria-label={card.title}
    >
      <header className={css['head']}>
        {props.grip}
        <Title className={css['title']}>
          <button type="button" className={css['toggle']} aria-expanded={card.isOpen} onClick={press}>
            {card.title}
            <Icon name="chevron" />
          </button>
        </Title>
        <About card={card} onPress={press} />
        <Actions card={card} />
      </header>
      {card.isOpen && <Body card={card} />}
    </article>
  );
}

/** The chips, the dates and the counts, in today's order. The category's pill filters the list to it. */
function About({ card, onPress }: { readonly card: WorkCard; readonly onPress: () => void }) {
  const { asked, change, openClass, quizLine } = usePage();
  const { categoryId } = card;
  return (
    <div className={css['about']}>
      {card.chips.map(chip => {
        const isFilter = chip.look === 'category' && categoryId !== null;
        return (
          <CardChip
            key={chip.look + chip.name}
            chip={chip}
            isOn={isFilter ? asked.categories.includes(categoryId) : null}
            onPress={isFilter ? () => change(was => pressCategory(was, categoryId)) : onPress}
          />
        );
      })}
      {card.copies.map(copy => (
        <button
          key={copy.classId}
          type="button"
          className={css['copy']}
          title={`Open this assessment in ${copy.name}`}
          onClick={() => openClass(copy.classId, copy.assessmentId)}
        >
          ⇄ {LABELS.alsoIn} {copy.shortName}
        </button>
      ))}
      {card.dates && <span className={css['dates']}>{card.dates}</span>}
      {card.counts.map(chip => (
        <CardChip key={chip.look} chip={chip} isOn={null} onPress={onPress} />
      ))}
      {!card.isDraft && quizLine(card.id, asked.show)}
      {card.asking && !card.isDraft && <GroupsAsking id={card.id} words={card.asking} />}
    </div>
  );
}

/** On a closed card too: students are waiting for an answer. */
function GroupsAsking({ id, words }: { readonly id: WorkCard['id']; readonly words: string }) {
  const { showAsking } = usePage();
  const show = (button: HTMLElement) =>
    showAsking(id, button.closest('header')?.querySelector<HTMLElement>('[aria-haspopup]') ?? null);
  return (
    <button type="button" className={css['asking']} onClick={event => show(event.currentTarget)}>
      <Icon name="people" />
      {words}
    </button>
  );
}

/** What there is to do with it. On a closed card they show when the pointer or the keyboard is there. */
function Actions({ card }: { readonly card: WorkCard }) {
  const { classId, asked } = usePage();
  return (
    <div className={css['actions']}>
      {card.isOpen && card.listening && <ListenToAll card={card} />}
      {card.isOpen && card.mayGradeWork && <GradeSubmissions card={card} />}
      {!asked.student && !card.isDraft && <ReturnGraded card={card} />}
      {card.isDraft && (
        <button
          type="button"
          className={css['main']}
          aria-label={`${LABELS.assign} ${card.title}`}
          onClick={() => assignDrafts(classId, [card.id])}
        >
          {LABELS.assign}
        </button>
      )}
      <CardMenu id={card.id} title={card.title} />
    </div>
  );
}

const reelsOf = (classId: ClassId, assessmentId: AssessmentId, those: readonly StudentId[]) =>
  those.flatMap(studentId => {
    const id = readRecordingShown(classId, studentId, assessmentId)?.id;
    return id ? [{ id, assessmentId, studentId }] : [];
  });

/** Plays every recording still to grade, one after another. */
function ListenToAll({ card }: { readonly card: WorkCard }) {
  const { classId } = usePage();
  const deck = useDeck();
  // The list is made afresh at each read, so only whether there is one is watched.
  const read = () => toListenTo(classId, card.id, card.toGrade);
  const hasAny = useDoor(() => read().length > 0);
  if (!hasAny) return null;
  return (
    <button type="button" className={css['main']} onClick={() => deck.listenToAll(reelsOf(classId, card.id, read()))}>
      <Icon name="play" />
      {LABELS.listenToAll}
    </button>
  );
}

function GradeSubmissions({ card }: { readonly card: WorkCard }) {
  const { asked, classId, openGrader } = usePage();
  const [first] = card.toGrade;
  const everyone = () => readStudents(classId, 'lastName').map(({ id }) => id);
  return (
    first && (
      <button
        type="button"
        className={css['tinted']}
        onClick={event => openGrader(card.id, everyone(), first, event.currentTarget, asked.show, true)}
      >
        {LABELS.gradeSubmissions}
        {card.listening && ` · ${card.listening}`}
      </button>
    )
  );
}

/** Return N Graded, while the class holds drafts of it. It asks first, naming them. */
function ReturnGraded({ card }: { readonly card: WorkCard }) {
  const { classId, ask } = usePage();
  const button = useRef<HTMLButtonElement>(null);
  const waiting = useDoor(() => readCardReturn(classId, card.id));
  if (!waiting) return null;
  const give = async () => {
    const next = button.current?.parentElement?.lastElementChild;
    if (!(await ask(waiting.question))) return;
    cardReturned(classId, card.id);
    if (next instanceof HTMLElement) next.focus({ preventScroll: true }); // this one goes with the drafts
  };
  return (
    <button
      ref={button}
      type="button"
      className={css['tinted']}
      title={waiting.tip}
      aria-label={`${waiting.label}, ${card.title}`}
      onClick={() => void give().catch(reportError)}
    >
      <Icon name="send" />
      {waiting.label}
    </button>
  );
}

function Body({ card }: { readonly card: WorkCard }) {
  const { ways } = usePage();
  return (
    <div data-inside>
      <div className={css['body']}>
        {card.body && <p className={css['words']}>{card.body}</p>}
        {card.means && <p className={css['means']}>{card.means}</p>}
        {card.isDraft && (
          <a className={css['edit']} href={ways.editPage(card.id)}>
            {LABELS.editAssessment}
          </a>
        )}
      </div>
      {!card.isDraft && <CardGrading assessmentId={card.id} students={card.students} />}
    </div>
  );
}
