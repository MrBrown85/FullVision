/**
 * Signing out of fullvision.ca warns of every photo that waits in the browser, another teacher's too: Sign Out deletes them all.
 */
import { expect, it } from 'vitest';
import { signOut } from '../door/account.ts';
import { sendTodays } from '../door/todaysWaiting.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';

it('says what would be lost when another teacher’s photo waits', async () => {
  const [mine, theirs] = ['aaaaaaaa-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-00000000000b'];
  localStorage.setItem('sb-app-auth-token', JSON.stringify({ user: { id: mine } }));
  const waits = { id: 'photo', batch: 'one', owner: theirs, ids: {}, status: 'queued', queued_at: 1 };
  PhotoQueue.configure({ store: { list: async () => [waits], update: async () => undefined } });
  await PhotoQueue.ready();
  sendTodays();
  expect(String(await signOut(false))).toMatch(/^1 change hasn’t reached the server yet/);
});
