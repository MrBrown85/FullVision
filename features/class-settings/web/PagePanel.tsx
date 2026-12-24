import type { ReactNode } from 'react';
import { useEffect, useId, useState } from 'react';
import type { PageCard } from '../../../data-api/cards.ts';
import { readUntil } from '../../../data-api/cards.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { mayChangeStudents } from '../../../data-api/pageStudents.ts';
import { readPageSwitches } from '../../../data-api/pageSwitches.ts';
import { openPreview } from '../../../data-api/preview.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Segments } from '../../../ui/Segments.tsx';
import { SidePanel } from '../../../ui/SidePanel.tsx';
import { cardFor, cardSaid, shortDay, statusSaid } from '../model/cards.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import type { PageFact } from '../model/studentPage.ts';
import { doneFacts, lastOpenedSaid, pageSaid, seesSaid } from '../model/studentPage.ts';
import { changer } from './changer.ts';
import parts from './Parts.module.css';
import css from './StudentPageTab.module.css';
import type { TabProps } from './TabProps.ts';
import type { CardsHere } from './useCards.ts';
import type { Making } from './useMakeCards.tsx';
import { useRead } from './useRead.ts';

interface Props extends TabProps {
  readonly student: PageStudent;
  readonly cards: CardsHere;
  readonly making: Making;
  readonly opener: HTMLElement | null;
  readonly onClose: () => void;
}

/** One student: what they see, what they have done, and their card. */
export function PagePanel(props: Props) {
  const { of, student, cards, opener, onClose } = props;
  const title = useId();
  const [isOpen, setIsOpen] = useState(true);
  const card = cardFor(cards.cards ?? [], student);
  const mayChange = useDoor(() => mayChangeStudents(of.id));
  useEffect(() => {
    document.getElementById(title)?.focus({ preventScroll: true });
  }, [title, student.id]);
  return (
    <SidePanel {...{ isOpen, opener }} isNarrow labelledBy={title} onClose={() => setIsOpen(false)} onGone={onClose}>
      <div className={parts['between']}>
        <h2 id={title} tabIndex={-1} className={parts['title']}>
          {student.name}
        </h2>
        <button type="button" className={parts['outline']} onClick={() => setIsOpen(false)}>
          {PAGE_LABELS.close}
        </button>
      </div>
      <p className={parts['hint']}>{lastOpenedSaid(card)}</p>
      <button
        type="button"
        className={parts['tinted']}
        onClick={event => void openPreview(of.id, student.id, event.currentTarget).catch(reportError)}
      >
        Preview as {student.firstName}
      </button>
      {mayChange && <Sees {...props} />}
      <Part title={`What ${student.firstName} Has Done`}>
        <Facts facts={doneFacts(student)} />
      </Part>
      <CardPart {...props} card={card} />
    </SidePanel>
  );
}

const Part = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <section className={css['part']}>
    <h3>{title}</h3>
    {children}
  </section>
);

const Facts = ({ facts }: { readonly facts: readonly PageFact[] }) => (
  <dl className={css['facts']}>
    {facts.flatMap(({ name, says, about }) => [
      <dt key={`${says}-name`}>{name}</dt>,
      <dd key={says}>
        {says}
        {about && <small>{about}</small>}
      </dd>,
    ])}
  </dl>
);

const PAGE_CHOICES = [
  { id: 'open', name: PAGE_LABELS.open },
  { id: 'paused', name: PAGE_LABELS.paused },
] as const;

function Sees({ of, say, student }: Props) {
  const classShows = useDoor(() => readPageSwitches(of.id).extras?.overall === true);
  const change = changer(of.id, say);
  const grades = [
    { id: 'class', name: `${PAGE_LABELS.useClass} (${classShows ? 'Shown' : 'Hidden'})` },
    { id: 'show', name: PAGE_LABELS.show },
    { id: 'hide', name: PAGE_LABELS.hide },
  ] as const;
  return (
    <Part title={`What ${student.firstName} Sees`}>
      {PAGE_LABELS.overallGrade}
      <Segments
        label={PAGE_LABELS.overallGrade}
        kind="toggles"
        segments={grades}
        chosen={student.grade}
        onChoose={grade => change([student], { grade })}
      />
      <p className={parts['hint']}>{seesSaid(student)}</p>
      Student Page
      <Segments
        label="Student Page"
        kind="toggles"
        segments={PAGE_CHOICES}
        chosen={student.isPaused ? 'paused' : 'open'}
        onChoose={to => change([student], { isPaused: to === 'paused' })}
      />
      <p className={parts['hint']}>{pageSaid(student)}</p>
    </Part>
  );
}

function CardPart({ of, student, cards, making, card }: Props & { readonly card: PageCard | null }) {
  const { today } = useRead(() => readUntil(of.id));
  const status = statusSaid(card, today).words;
  const facts = [
    { name: PAGE_LABELS.card, says: cardSaid(card) },
    ...(status ? [{ name: PAGE_LABELS.status, says: status }] : []),
    ...(card?.until ? [{ name: PAGE_LABELS.worksUntilDay, says: shortDay(card.until) }] : []),
  ];
  const button = (name: string, onPress: () => void, about?: string) => (
    <button type="button" className={parts['outline']} title={about} disabled={cards.isBusy} onClick={onPress}>
      {name}
    </button>
  );
  return (
    <Part title={PAGE_LABELS.card}>
      <Facts facts={facts} />
      {card && (
        <div className={parts['row']}>
          {card.locked && button(PAGE_LABELS.unlock, () => cards.unlock(card.id))}
          {button(PAGE_LABELS.replaceAndShow, () => making.replace(student, true), PAGE_LABELS.aboutReplaceShow)}
          {button(PAGE_LABELS.replaceAndPrint, () => making.replace(student, false), PAGE_LABELS.aboutReplacePrint)}
        </div>
      )}
    </Part>
  );
}
