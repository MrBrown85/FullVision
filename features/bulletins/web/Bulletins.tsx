import { useRef } from 'react';
import type { Readers } from '../../../data-api/bulletins.ts';
import { refreshBulletins } from '../../../data-api/bulletins.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { DaySection } from '../../../ui/DaySection.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import { readersWords } from '../model/feed.ts';
import { LABELS } from '../model/labels.ts';
import { BulletinCard } from './BulletinCard.tsx';
import css from './Bulletins.module.css';
import { useBulletins, useGlide } from './useBulletins.ts';

/** An address in today's FullVision, at this class. It can do what this page can't yet. */
export type TodayAt = (path: string, asks?: Readonly<Record<string, string>>) => string;

/** What the class has been told, the pinned first, then the newest. */
export function Bulletins({ classId, todayAt }: { readonly classId: ClassId; readonly todayAt: TodayAt }) {
  const { state, readers, feed } = useBulletins(classId);
  const column = useRef<HTMLDivElement>(null);
  useGlide(column, state === 'here', feed);
  return (
    <div className={css['page']}>
      <div ref={column} className={css['column']}>
        <header className={css['head']}>
          <h1 className={css['title']}>{LABELS.bulletins}</h1>
          {state === 'here' && <WhoCanRead readers={readers} todayAt={todayAt} />}
        </header>
        {state !== 'missing' && (
          <a className={css['write']} href={todayAt('/bulletins', { write: '1' })}>
            {LABELS.write}
          </a>
        )}
        {feed.empty && (
          <Nothing {...feed.empty} onTryAgain={feed.empty.canTryAgain ? () => refreshBulletins(classId) : null} />
        )}
        {feed.sections.map(({ name, isPinned, cards }) => (
          <DaySection key={name} name={name} icon={isPinned && <Icon name="pin" />}>
            {cards.map(card => (
              <BulletinCard key={card.id} card={card} todayAt={todayAt} />
            ))}
          </DaySection>
        ))}
      </div>
    </div>
  );
}

/** Beside the title: only what keeps students from reading, and the way to see what they see. */
function WhoCanRead({ readers, todayAt }: { readonly readers: Readers; readonly todayAt: TodayAt }) {
  const settings = todayAt('/dashboard', { manage: 'student-page' });
  if (!readers.isPageOn)
    return (
      <p className={css['note']}>
        {LABELS.pageOff} <a href={settings}>{LABELS.classSettings}</a>
      </p>
    );
  const { withoutCard, paused } = readersWords(readers);
  return (
    <>
      <p className={css['note']}>
        {withoutCard && <a href={settings}>{withoutCard}</a>}
        {withoutCard && paused && ' · '}
        {paused}
      </p>
      {readers.hasStudents && (
        <a className={css['view']} href={todayAt('/bulletins')}>
          {LABELS.viewAsStudent}
        </a>
      )}
    </>
  );
}
