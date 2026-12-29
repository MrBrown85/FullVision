// Bulletins made for a test.
import type { Bulletin } from '../../../data-api/bulletins.ts';
import { toBulletinFileId, toBulletinId } from '../../../data-api/ids.ts';

/** An announcement posted at 10:15 on November 17, unless it says otherwise. */
export const madeBulletin = (more: Partial<Bulletin> = {}): Bulletin => ({
  id: toBulletinId('one'),
  key: 'one',
  kind: 'announcement',
  words: 'Bring a calculator.',
  link: null,
  files: [],
  isPinned: false,
  pinnedUntil: '',
  posted: new Date('2026-11-17T10:15').toISOString(),
  isEdited: false,
  state: 'posted',
  takeBackKey: '',
  reactionsOn: false,
  seen: null,
  reactions: '',
  work: null,
  ...more,
});

export const madeFile = (pages: number) => ({
  id: toBulletinFileId(`file${pages}`),
  kind: 'pdf' as const,
  name: 'Reading',
  pages,
  hasPictures: true,
});
