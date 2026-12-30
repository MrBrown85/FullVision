/**
 * Signing out of fullvision.ca deletes the photos of the teacher who signs out, after saying that they wait. Another
 * teacher's stay in the browser for them, and are not this one's to be told of.
 */
import { expect, it } from 'vitest';
import { runInThisContext } from 'node:vm';
import { signOut } from '../door/account.ts';
import { sendTodays } from '../door/todaysWaiting.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';
import { appSource } from './helpers/app-source.js';

const [MINE, THEIRS] = ['aaaaaaaa-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-00000000000b'];

/** The browser's store of photos, with one of each of these teachers'. Answers with whose are still in it. */
async function photosOf(...owners) {
  let kept = owners.map(owner => ({ id: owner, batch: owner, owner, ids: {}, status: 'queued', queued_at: 1 }));
  const store = {
    list: async () => [...kept],
    update: async () => undefined,
    remove: async ids => void (kept = kept.filter(({ id }) => !ids.includes(id))),
    clear: async () => void (kept = []),
  };
  PhotoQueue.configure({ store });
  await PhotoQueue.ready();
  return () => kept.map(({ owner }) => owner);
}

it('deletes the photos of the teacher who signs out, and keeps another teacher’s without a word of them', async () => {
  globalThis.__ENV = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_KEY: 'sbp_example_key' };
  const auth = { signOut: async () => ({ error: null }), onAuthStateChange: () => ({ data: { subscription: {} } }) };
  globalThis.supabase = { createClient: () => ({ auth }) };
  document.cookie = '';
  runInThisContext(appSource('shared/supabase.ts'), { filename: 'shared/supabase.ts' }); // Sign Out itself
  localStorage.setItem('sb-app-auth-token', JSON.stringify({ user: { id: MINE } }));
  let left = await photosOf(MINE, THEIRS);
  sendTodays();
  expect(String(await signOut(false))).toMatch(/^1 change hasn’t reached the server yet/);
  expect(left()).toEqual([MINE, THEIRS]);
  expect(await signOut(true)).toBe(null);
  expect(left()).toEqual([THEIRS]);

  localStorage.setItem('sb-app-auth-token', JSON.stringify({ user: { id: MINE } }));
  left = await photosOf(THEIRS);
  expect(await signOut(false)).toBe(null);
  expect(left()).toEqual([THEIRS]);
});
