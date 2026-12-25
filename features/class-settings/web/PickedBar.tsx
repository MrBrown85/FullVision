import type { ReactNode } from 'react';
import type { PageStudent, StudentChange } from '../../../data-api/pageStudents.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import { changer } from './changer.ts';
import parts from './Parts.module.css';
import css from './StudentPageTab.module.css';
import type { TabProps } from './TabProps.ts';
import type { CardsHere } from './useCards.ts';
import type { Making } from './useMakeCards.tsx';

interface Props extends Pick<TabProps, 'of' | 'say'> {
  readonly picked: readonly PageStudent[];
  readonly mayChange: boolean;
  readonly cards: CardsHere;
  readonly making: Making;
  readonly onClear: () => void;
}

/** For the students ticked: what they see, their page, and their cards. */
export function PickedBar(props: Props) {
  const { of, say, picked, mayChange, cards, making, onClear } = props;
  const change = changer(of.id, say);
  const card = (name: string, about: string, isShown: boolean) => (
    <button
      type="button"
      className={parts['outline']}
      title={about}
      disabled={cards.isBusy}
      onClick={() => void making.replaceMany(picked, isShown).then(isDone => isDone && onClear(), reportError)}
    >
      {name}
    </button>
  );
  return (
    <div className={css['bar']} role="toolbar" aria-label="Selected students">
      <strong role="status">{picked.length} Selected</strong>
      {mayChange && <Sees change={to => change(picked, to)} />}
      <Group name={PAGE_LABELS.card}>
        {card(PAGE_LABELS.replaceAndShow, PAGE_LABELS.eachReplaceShow, true)}
        {card(PAGE_LABELS.replaceAndPrint, PAGE_LABELS.eachReplacePrint, false)}
      </Group>
      <button type="button" className={parts['link']} onClick={onClear}>
        {PAGE_LABELS.clearSelection}
      </button>
    </div>
  );
}

/** What they see on their page, and whether it opens. */
function Sees(props: { readonly change: (to: StudentChange) => void }) {
  const button = (name: string, full: string, about: string, to: StudentChange) => (
    <button type="button" className={parts['outline']} aria-label={full} title={about} onClick={() => props.change(to)}>
      {name}
    </button>
  );
  return (
    <>
      <Group name={PAGE_LABELS.overallGrade}>
        {button(PAGE_LABELS.show, 'Show Overall Grade', PAGE_LABELS.theySee, { grade: 'show' })}
        {button(PAGE_LABELS.hide, 'Hide Overall Grade', PAGE_LABELS.theyDont, { grade: 'hide' })}
        {button(PAGE_LABELS.useClass, 'Overall Grade: Use Class Setting', PAGE_LABELS.theyFollow, {
          grade: 'class',
        })}
      </Group>
      <Group name="Student Page">
        {button(PAGE_LABELS.pause, 'Pause Student Page', PAGE_LABELS.pageOff, { isPaused: true })}
        {button(PAGE_LABELS.resume, 'Resume Student Page', PAGE_LABELS.pageBack, { isPaused: false })}
      </Group>
    </>
  );
}

const Group = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <div className={css['group']} role="group" aria-label={name}>
    <span aria-hidden="true">{name}</span>
    {children}
  </div>
);
