// What Unsubmit asks first: what goes, who can send it again, and what stays.
import type { UnsubmitAsk } from '../data-api/handIn.ts';
import type { Handin } from './sentWork.ts';
import { originalOf, pagesIn } from './whatCame.ts';

interface Asked {
  readonly first: string;
  /** As they are kept: "she/her". */
  readonly pronouns: string;
  /** The work's title. */
  readonly title: string;
  readonly sent: Handin;
  /** Whether the teacher has pinned comments to the writing in it. */
  readonly hasPins: boolean;
}

const PRONOUNS = { she: ['her', 'she', 'Her'], he: ['him', 'he', 'His'], they: ['them', 'they', 'Their'] } as const;

const photos = (count: number): string => `${count} ${count === 1 ? 'photo' : 'photos'}`;
const added = (count: number): string => (count === 1 ? 'page' : `${count} pages`);

/** "Ada’s 2 photos and the page you added for Lab 3". */
function pagesGone({ first, title, sent }: Asked): string {
  const pages = pagesIn(sent);
  const theirs = pages.filter(({ isByStudent }) => isByStudent).length;
  const yours = pages.length - theirs;
  if (!theirs) return `The ${added(yours)} you added for ${first} on ${title}`;
  return `${first}’s ${photos(theirs)}${yours ? ` and the ${added(yours)} you added` : ''} for ${title}`;
}

export function askFor(asked: Asked): UnsubmitAsk {
  const { first, title, sent, hasPins } = asked;
  const said = /^(she|he|they)\b/.exec(asked.pronouns.trim().toLowerCase())?.[1];
  const pronouns = said === 'she' || said === 'he' || said === 'they' ? PRONOUNS[said] : null;
  const who = pronouns?.[1] ?? first;
  const stays = hasPins
    ? 'grade and Overall Comment stay. Your comments on the writing are deleted and can’t come back.'
    : 'grade and your comments stay.';
  const whose = `${pronouns?.[2] ?? `${first}’s`} ${stays}`;
  const pages = pagesIn(sent).length;
  const ask = (message: string, isDanger: boolean) => ({ title: `Unsubmit ${first}’s Work?`, message, isDanger });
  if (pages) {
    const gone = `${pagesGone(asked)} ${pages === 1 ? 'is' : 'are'} deleted, and ${who} can send it again. ${whose}`;
    return ask(`${gone} Deleted photos can’t come back.`, true);
  }
  if (sent.writing && sent.isByStudent) {
    const [to, they, their] = pronouns ?? PRONOUNS.they;
    const back = `${first}’s writing on ${title} goes back to ${to} as a draft, and ${they} can send it again.`;
    return ask(`${back} ${their} ${stays}`, hasPins);
  }
  const app = !sent.writing && originalOf(sent)?.app;
  if (app) {
    const gone = `${first}’s ${app} file for ${title} is deleted, and ${who} can send it again.`;
    return ask(`${gone} ${whose} A deleted file can’t come back.`, true);
  }
  return ask(`${first}’s work on ${title} goes back to not handed in, and ${who} can send it again. ${whose}`, hasPins);
}
