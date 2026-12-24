import { useEffect, useState } from 'react';
import type { StudentHandIn } from '../../../data-api/studentHandIns.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { LABELS } from '../model/labels.ts';
import type { WorkTab } from '../model/work.ts';
import { readWorkTab, WORK_SORTS } from '../model/work.ts';
import type { FlipPlace } from './FlipThrough.tsx';
import { FlipThrough } from './FlipThrough.tsx';
import { ShowChips } from './ShowChips.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { askForPicture } from './usePicture.ts';
import { useSliding } from './useSliding.ts';
import type { WorkView } from './useWorkView.ts';
import { useWays } from './ways.ts';
import css from './Work.module.css';
import { WorkCard } from './WorkCard.tsx';

/** The student's work that is in, a card for each piece. */
export function Work({ view }: { readonly view: WorkView }) {
  const { classId, studentId, shortName, grade } = useWays();
  const { competency, category, show, sort } = view.picks;
  const tab = useDoor(() => readWorkTab(classId, studentId, competency, category, show, sort));
  const [flipping, setFlipping] = useState<FlipPlace | null>(null);
  const list = useSliding(tab.cards.map(({ id }) => id).join());
  if (!tab.hasWork) return <p className={css['none']}>No work has come in from {shortName} yet.</p>;
  const withPages = tab.cards.filter(({ handIn }) => handIn.pages.length > 0);
  return (
    <div className={css['tab']}>
      <Bar tab={tab} view={view} onFlip={withPages.length ? () => setFlipping({ piece: 0, page: 0 }) : null} />
      <Tools tab={tab} view={view} />
      <div className={css['head']}>
        <h3>{LABELS.allWork}</h3>
        <span aria-live="polite">{tab.count}</span>
      </div>
      <div ref={list} className={css['cards']}>
        {tab.cards.map(card => (
          <WorkCard key={card.id} card={card} />
        ))}
      </div>
      {!tab.cards.length && <p className={css['none']}>{LABELS.noWorkMatches}</p>}
      {flipping && (
        <FlipThrough
          cards={withPages}
          at={flipping}
          onGo={setFlipping}
          onGrade={id => {
            setFlipping(null);
            grade(id, null, () => setFlipping(flipping));
          }}
          onClose={() => setFlipping(null)}
        />
      )}
    </div>
  );
}

const Bar = (props: { readonly tab: WorkTab; readonly view: WorkView; readonly onFlip: (() => void) | null }) => (
  <div className={css['bar']}>
    {props.tab.competencies.length > 0 && (
      <ShowChips
        label={LABELS.competencies}
        chips={[{ id: '', name: LABELS.allCompetencies }, ...props.tab.competencies]}
        chosen={props.tab.picks.competency}
        onChoose={id => props.view.pick({ competency: id })}
      />
    )}
    <button type="button" className={css['flip']} disabled={!props.onFlip} onClick={() => props.onFlip?.()}>
      {LABELS.flipThrough}
    </button>
  </div>
);

const Tools = ({ tab, view }: { readonly tab: WorkTab; readonly view: WorkView }) => (
  <div className={css['tools']}>
    <span className={css['label']} aria-hidden>
      {LABELS.show}
    </span>
    <Segments
      label={LABELS.show}
      kind="toggles"
      segments={tab.shows.map(({ id, name, count }) => ({ id, name: `${name} ${count}` }))}
      chosen={tab.picks.show}
      onChoose={show => view.pick({ show })}
    />
    {tab.categories.length > 0 && (
      <Picker
        label={LABELS.category}
        isSmall
        choices={[{ id: '', name: LABELS.allCategories }, ...tab.categories]}
        chosen={tab.picks.category}
        onChoose={category => view.pick({ category })}
      />
    )}
    <span className={css['sort']}>
      <span className={css['label']} aria-hidden>
        {LABELS.sort}
      </span>
      <Segments
        label={LABELS.sort}
        kind="toggles"
        segments={WORK_SORTS}
        chosen={tab.picks.sort}
        onChoose={sort => view.pick({ sort })}
      />
    </span>
  </div>
);

/** The first screen of cards, at 1366 by 900. */
const FIRST_SCREEN = 18;

/** Asks for the first pictures before the tab is opened, unless the browser is set to save data. */
export function useFirstPictures(work: readonly StudentHandIn[]): void {
  const { classId, studentId } = useWays();
  useEffect(() => {
    if (savesData()) return;
    for (const { assessmentId, pages, writing } of work.slice(0, FIRST_SCREEN)) {
      const page = pages[0];
      if (page?.hasThumb && !writing.length) askForPicture({ classId, studentId, assessmentId }, page.id, 'thumb');
    }
  }, [classId, studentId, work]);
}

function savesData(): boolean {
  const connection: unknown = 'connection' in navigator ? navigator.connection : null;
  return (
    typeof connection === 'object' && connection !== null && 'saveData' in connection && connection.saveData === true
  );
}
