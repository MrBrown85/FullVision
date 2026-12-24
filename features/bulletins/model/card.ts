// What a teacher can do with a bulletin from its own menu.
import type { Bulletin } from '../../../data-api/bulletins.ts';

export interface CardMenu {
  readonly canEdit: boolean;
  /** What Share gives: a reminder's words, then its link. '' for nothing to share. */
  readonly share: string;
  readonly canPin: boolean;
  readonly canDelete: boolean;
}

/** One not sent yet has no menu, and one whose file never finished can only be deleted. */
export function menuOf({ state, kind, words, link }: Bulletin): CardMenu {
  const isPosted = state === 'posted';
  const linkLine = link && `${link.name === link.site ? '' : `${link.name}: `}${link.href}`;
  return {
    canEdit: isPosted,
    share: isPosted && kind === 'reminder' ? [words.trim(), linkLine].filter(Boolean).join('\n') : '',
    canPin: isPosted,
    canDelete: state !== 'waiting',
  };
}

/** What to ask before it is deleted. There is no Undo. */
export const deleteMessage = ({ files }: Pick<Bulletin, 'files'>): string =>
  `Delete this bulletin? Students will no longer see it, and who has seen it is deleted too.${files.length ? ' Its file is deleted and can’t come back.' : ''}`;
