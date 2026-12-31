import { useEffect, useEffectEvent, useRef } from 'react';
import { letGoOfPictures } from '../../../data-api/bulletinPictures.ts';
import { refreshBulletins } from '../../../data-api/bulletins.ts';
import { openPreview } from '../../../data-api/preview.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { DaySection } from '../../../ui/DaySection.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import type { BulletinsPage } from '../model/feed.ts';
import { LABELS } from '../model/labels.ts';
import { BulletinCard } from './BulletinCard.tsx';
import css from './Bulletins.module.css';
import type { ComposerWays } from './Composer.tsx';
import { Composer } from './Composer.tsx';
import { Returned } from './Returned.tsx';
import { useBulletins, useGlide, useKeyboardKept } from './useBulletins.ts';
import type { BulletinsAsked } from './useCards.tsx';
import { useArrival, useCards } from './useCards.tsx';

/** Where the page leads. */
export interface Ways {
  /** Class Settings, at Student Page. */
  readonly settings: string;
  readonly assessment: (id: AssessmentId) => string;
}

/** What the class has been told, the pinned first, then the newest, under the box to tell it more. `asks`: what a link
    here asks for. */
export function Bulletins(props: {
  readonly classId: ClassId;
  readonly ways: Ways;
  readonly asks: BulletinsAsked | null;
  /** The one selected in the class list. */
  readonly student: StudentId | null;
}) {
  const { classId, ways, asks } = props;
  const page = useBulletins(classId);
  const { state, feed } = page;
  const column = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerWays>(null);
  const cards = useCards(classId, composer);
  const arrived = useArrival(asks, feed, cards.openSeen);
  useKeyboardKept(column);
  useGlide(column, state === 'here', feed);
  useEffect(() => letGoOfPictures, [classId]);
  const write = useEffectEvent(() => composer.current?.open());
  const isAsked = asks?.write !== undefined;
  useEffect(() => {
    if (isAsked) queueMicrotask(write); // it draws the box at once, which it can't inside an effect
  }, [isAsked]);
  return (
    <div className={css['page']}>
      <div ref={column} className={css['column']}>
        <Head classId={classId} page={page} ways={ways} student={props.student} />
        {state !== 'missing' && (
          <>
            <Composer classId={classId} ref={composer} onRefused={cards.tell} />
            <Returned classId={classId} onRest={() => composer.current?.rest()} />
          </>
        )}
        <Feed classId={classId} feed={feed} ways={ways} cards={cards} arrived={arrived} />
        <Nothing {...feed.empty} onTryAgain={state === 'failed' ? () => refreshBulletins(classId) : null} />
        {cards.box}
      </div>
    </div>
  );
}

function Feed(props: {
  readonly classId: ClassId;
  readonly feed: BulletinsPage['feed'];
  readonly ways: Ways;
  readonly cards: ReturnType<typeof useCards>;
  readonly arrived: string | null;
}) {
  const { cards } = props;
  return props.feed.sections.map(({ name, isPinned, cards: shown }) => (
    <DaySection key={name} name={name} hasLine icon={isPinned && <Icon name="pin" />}>
      {shown.map(card => {
        const { id, key } = card.bulletin;
        return (
          <BulletinCard
            key={key}
            classId={props.classId}
            card={card}
            ways={props.ways}
            on={cards.on}
            isSeenOpen={cards.isSeenOpen(id)}
            onSeen={() => cards.toggleSeen(id)}
            problem={cards.problemOf(id)}
            onProblem={why => cards.tell(id, why)}
            isArrived={props.arrived === id}
          />
        );
      })}
    </DaySection>
  ));
}

function Head(props: {
  readonly classId: ClassId;
  readonly page: BulletinsPage;
  readonly ways: Ways;
  readonly student: StudentId | null;
}) {
  const { classId, page, ways } = props;
  /** As the student selected in the class list, or else the first. */
  const viewAs = async (opener: HTMLElement) => {
    const student = props.student ?? readStudents(classId, 'lastName')[0]?.id;
    if (student) await openPreview(classId, student, opener, 'bulletins');
  };
  return (
    <header className={css['head']}>
      <h1 className={css['title']}>{LABELS.bulletins}</h1>
      {page.state === 'here' && <WhoCanRead page={page} settings={ways.settings} />}
      {page.mayViewAsStudent && (
        <button
          type="button"
          className={css['view']}
          onClick={event => void viewAs(event.currentTarget).catch(reportError)}
        >
          {LABELS.viewAsStudent}
        </button>
      )}
    </header>
  );
}

/** Beside the title: only what keeps students from reading. */
function WhoCanRead({ page, settings }: { readonly page: BulletinsPage; readonly settings: string }) {
  if (!page.isPageOn)
    return (
      <p className={css['note']}>
        {LABELS.pageOff} <a href={settings}>{LABELS.classSettings}</a>
      </p>
    );
  const { withoutCard, paused } = page.readers;
  return (
    <p className={css['note']}>
      {withoutCard && <a href={settings}>{withoutCard}</a>}
      {withoutCard && paused && ' · '}
      {paused}
    </p>
  );
}
