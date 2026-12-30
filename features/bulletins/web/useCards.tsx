import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Answer } from '../../../data-api/bulletinPosts.ts';
import { pinBulletin, removeBulletin, takeBack } from '../../../data-api/bulletinPosts.ts';
import type { Bulletin } from '../../../data-api/bulletins.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { deleteMessage } from '../model/card.ts';
import type { BulletinFeed } from '../model/feed.ts';
import { LABELS } from '../model/labels.ts';
import { editInBox } from '../model/boxes.ts';
import type { CardActions } from './CardMenu.tsx';
import type { ComposerWays } from './Composer.tsx';

/** What the cards do, whose list of who has seen it is open, and what went wrong with each. */
export function useCards(classId: ClassId, composer: RefObject<ComposerWays | null>) {
  const [open, setOpen] = useState<readonly string[]>([]);
  const [problems, setProblems] = useState<Readonly<Record<string, string>>>({});
  const question = useQuestion();
  const tell = (id: string, why: string) => setProblems(now => ({ ...now, [id]: why }));
  const act = async ({ id }: Bulletin, does: () => Promise<Answer>) => {
    tell(id, '');
    tell(id, (await does()).why);
  };
  const edit = ({ id }: Bulletin) => {
    if (!editInBox(classId, id)) return;
    tell(id, '');
    // The menu gives the keyboard back to its button first.
    setTimeout(() => composer.current?.open(), 0);
  };
  const remove = async (bulletin: Bulletin) => {
    const asks = { title: LABELS.deleteTitle, message: deleteMessage(bulletin), yes: LABELS.delete, no: LABELS.keepIt };
    if (!(await question.ask({ ...asks, isDanger: true }))) return;
    await act(bulletin, () => removeBulletin(classId, bulletin.id));
    composer.current?.rest();
  };
  const on: CardActions = {
    edit,
    pin: bulletin => void act(bulletin, () => pinBulletin(classId, bulletin.id, !bulletin.isPinned)).catch(reportError),
    remove: bulletin => void remove(bulletin).catch(reportError),
    takeBack: ({ takeBackKey }) => {
      takeBack(classId, takeBackKey);
      setTimeout(() => composer.current?.rest(), 0);
    },
  };
  return {
    box: question.box,
    on,
    tell,
    problemOf: (id: string) => problems[id] ?? '',
    isSeenOpen: (id: string) => open.includes(id),
    openSeen: (id: string) => setOpen(now => [...now, id]),
    toggleSeen: (id: string) => {
      tell(id, '');
      setOpen(open.includes(id) ? open.filter(each => each !== id) : [...open, id]);
    },
  };
}

/** What a link to the page asks for: to `write`, or a bulletin's id to `open`, or to say who has `seen` it. */
export interface BulletinsAsked {
  readonly write?: string | undefined;
  readonly open?: string | undefined;
  readonly seen?: string | undefined;
}

/** Goes to the bulletin a link names once it is here: scrolled to, outlined for four seconds, and with the keyboard on
    it, or on who has seen it when the link asks for that. */
export function useArrival(
  asks: BulletinsAsked | null,
  feed: BulletinFeed,
  onSeen: (id: string) => void,
): string | null {
  const [arrived, setArrived] = useState<string | null>(null);
  const seen = asks?.seen;
  const id = seen ?? asks?.open;
  const isHere = feed.sections.some(({ cards }) => cards.some(({ bulletin }) => bulletin.id === id));
  const [answered, setAnswered] = useState<BulletinsAsked | null>(null);
  if (id && isHere && answered !== asks) {
    setAnswered(asks);
    setArrived(id);
    if (seen) onSeen(id);
  }
  const waiting = useRef('');
  useEffect(() => {
    const card = arrived && document.getElementById(arrived);
    if (!card) return undefined;
    card.scrollIntoView({ block: 'start' });
    card.focus({ preventScroll: true });
    waiting.current = seen ? arrived : '';
    const timer = setTimeout(() => setArrived(null), 4000);
    return () => clearTimeout(timer);
  }, [arrived, seen]);
  // Who has seen it can come after the bulletin has. The keyboard goes on to it then, unless the teacher has moved it.
  useEffect(() => {
    const card = waiting.current && document.getElementById(waiting.current);
    const button = card && card.querySelector<HTMLElement>('[data-part="seen"]');
    if (!button) return;
    waiting.current = '';
    if (document.activeElement === card) button.focus({ preventScroll: true });
  }, [arrived, feed]);
  return arrived;
}
