import { useEffect, useState } from 'react';
import { readUntil } from '../../../data-api/cards.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { askForOptions, readPageStudents } from '../../../data-api/pageStudents.ts';
import { readPageSwitches } from '../../../data-api/pageSwitches.ts';
import { openPreview } from '../../../data-api/preview.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import type { FilterId } from '../model/cards.ts';
import { cardsSaid, untilSaid } from '../model/cards.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import { PagePanel } from './PagePanel.tsx';
import { PageStudents } from './PageStudents.tsx';
import { PageSwitch, Switches } from './PageSwitches.tsx';
import parts from './Parts.module.css';
import { StickerRow } from './StickerSheets.tsx';
import css from './StudentPageTab.module.css';
import type { TabProps } from './TabProps.ts';
import type { CardsHere } from './useCards.ts';
import { useCards } from './useCards.ts';
import { useMakeCards } from './useMakeCards.tsx';
import { useRead } from './useRead.ts';

/** Student Page: the switch, then what students can do on it, their cards, and each student. */
export function StudentPageTab(props: TabProps) {
  const { of, ask } = props;
  const { isOn } = useDoor(() => readPageSwitches(of.id));
  return (
    <div className={parts['stack']}>
      <PageSwitch classId={of.id} ask={ask} />
      {isOn ? (
        <PageOn {...props} />
      ) : (
        of.students !== 0 && (
          <Card title={PAGE_LABELS.stickers}>
            <StickerRow of={of} ask={ask} />
          </Card>
        )
      )}
    </div>
  );
}

function PageOn(props: TabProps) {
  const { of, ask } = props;
  const students = useDoor(() => readPageStudents(of.id));
  const cards = useCards(of.id);
  const making = useMakeCards({ of, ask, cards, students, site: new URL(props.today).origin });
  const [filter, setFilter] = useState<FilterId>('all');
  const [opened, setOpened] = useState<StudentId | null>(null);
  const [picked, setPicked] = useState<StudentId | null>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  useEffect(() => {
    askForOptions(of.id).catch(reportError);
  }, [of.id]);
  const previewed = students.find(({ id }) => id === picked) ?? students[0] ?? null;
  const showOne = students.find(({ id }) => id === opened);
  const open = (id: StudentId, button: HTMLElement) => {
    setOpener(button);
    setOpened(was => (was === id ? null : id));
  };
  return (
    <div className={css['beside']} data-panel={showOne ? true : undefined}>
      <div className={css['body']}>
        <div className={parts['stack']}>
          <Switches {...{ of, ask, students, previewed }} onExceptions={() => setFilter('exceptions')} />
          <PageStudents
            {...props}
            {...{ students, cards, making, filter, opened }}
            onFilter={setFilter}
            onOpen={open}
          />
        </div>
        <div className={`${parts['stack']} ${css['side']}`}>
          <CardsShort {...{ of, cards, students }} />
          {previewed && <PreviewCard {...{ of, students, previewed }} onPick={setPicked} />}
        </div>
      </div>
      {showOne && (
        <PagePanel
          {...props}
          {...{ cards, making, opener }}
          student={showOne}
          onClose={() => {
            setOpened(null);
            opener?.focus();
          }}
        />
      )}
      {making.pages}
    </div>
  );
}

/** The cards in a line, and the way to the full list. */
function CardsShort(
  props: Pick<TabProps, 'of'> & { readonly cards: CardsHere; readonly students: readonly PageStudent[] },
) {
  const { of, cards, students } = props;
  const until = useRead(() => readUntil(of.id));
  const count = cards.cards ? cardsSaid(cards.cards, students) : cards.hasFailed ? null : PAGE_LABELS.loadingCards;
  const manage = () => {
    const title = document.getElementById('page-students');
    title?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    title?.focus({ preventScroll: true });
  };
  return (
    <Card title={PAGE_LABELS.studentCards}>
      <strong>{count ?? PAGE_LABELS.couldNotLoad}</strong>
      <p className={parts['hint']}>{untilSaid(until)}</p>
      <div>
        <button type="button" className={parts['main']} onClick={manage}>
          {PAGE_LABELS.manageCards}
        </button>
      </div>
    </Card>
  );
}

function PreviewCard(
  props: Pick<TabProps, 'of'> & {
    readonly students: readonly PageStudent[];
    readonly previewed: PageStudent;
    readonly onPick: (id: StudentId) => void;
  },
) {
  const { of, students, previewed, onPick } = props;
  return (
    <Card title={PAGE_LABELS.preview}>
      <p className={parts['hint']}>{PAGE_LABELS.aboutPreview}</p>
      <Picker label={PAGE_LABELS.student} choices={students} chosen={previewed.id} onChoose={onPick} />
      <div>
        <button
          type="button"
          className={parts['tinted']}
          onClick={event => void openPreview(of.id, previewed.id, event.currentTarget).catch(reportError)}
        >
          {PAGE_LABELS.openPreview}
        </button>
      </div>
    </Card>
  );
}
