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
  const button = (name: string, full: string, to: StudentChange) => (
    <button type="button" className={parts['outline']} aria-label={full} onClick={() => change(picked, to)}>
      {name}
    </button>
  );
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
      {mayChange && (
        <>
          <Group name={PAGE_LABELS.overallGrade}>
            {button(PAGE_LABELS.show, 'Show Overall Grade', { grade: 'show' })}
            {button(PAGE_LABELS.hide, 'Hide Overall Grade', { grade: 'hide' })}
            {button(PAGE_LABELS.useClass, 'Overall Grade: Use Class Setting', { grade: 'class' })}
          </Group>
          <Group name="Student Page">
            {button(PAGE_LABELS.pause, 'Pause Student Page', { isPaused: true })}
            {button(PAGE_LABELS.resume, 'Resume Student Page', { isPaused: false })}
          </Group>
        </>
      )}
      <Group name={PAGE_LABELS.card}>
        {card(PAGE_LABELS.replaceAndShow, PAGE_LABELS.aboutReplaceShow, true)}
        {card(PAGE_LABELS.replaceAndPrint, PAGE_LABELS.aboutReplacePrint, false)}
      </Group>
      <button type="button" className={parts['link']} onClick={onClear}>
        {PAGE_LABELS.clearSelection}
      </button>
    </div>
  );
}

const Group = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <div className={css['group']} role="group" aria-label={name}>
    <span aria-hidden="true">{name}</span>
    {children}
  </div>
);
