/**
 * Who can see what: a teacher who signs in with Google has no password, and one with no classes has only Settings to go to.
 * Email Me a Link there asks for a link to choose one, to the address of their own account and no other, and says it was
 * sent only when it was. On the new layer the live site runs on. The browser test that held it runs on the old layer alone
 * (e2e/new-settings.spec.js, "a teacher with no classes and no password").
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { draw, takeAway, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/account.ts')),
    ...(await import('../features/settings/web/Settings.tsx')),
    ...(await import('../shared/session-calls.ts')),
  };
});
afterEach(() => {
  takeAway();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const OWN = 'made.up@example.com';
const SENT = 'Password reset email sent. Check your inbox.';

/** Settings, for a teacher with no classes. `answers` is what the sign-in service says to each link asked for. */
async function openSettings(...answers) {
  const { started } = await startLive([]);
  expect(await started).toBeNull();
  expect(app.openClassId()).toBeNull();
  vi.stubGlobal('location', { origin: 'https://fullvision.test' });
  const asked = [];
  const auth = {
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    resetPasswordForEmail: async (email, { redirectTo }) => {
      asked.push([email, redirectTo]);
      return { error: answers.shift() ?? null };
    },
  };
  vi.spyOn(app.session, 'client').mockReturnValue({ auth });
  app.keepAccount({ id: 'teacher', email: OWN, user_metadata: { display_name: 'Made Up' } });
  await draw(app.createElement(app.Settings, { privacyPage: '/privacy' }));
  const button = [...document.querySelectorAll('button')].find(each => each.textContent === 'Email Me a Link');
  return { asked, press: () => button.dispatchEvent(new Event('click', { bubbles: true })) };
}
const says = () => document.body.textContent;

it('a teacher with no classes is sent a link to choose a password, at their own address', async () => {
  const { asked, press } = await openSettings();
  press();
  await vi.waitFor(() => expect(says()).toContain(SENT));
  expect(asked).toEqual([[OWN, 'https://fullvision.test/login.html?reset=1']]);
});

it('a link that wasn’t sent is never said to be, and can be asked for again', async () => {
  const { asked, press } = await openSettings(new Error('Wait a minute.'));
  press();
  await vi.waitFor(() => expect(says()).toContain('Wait a minute.'));
  expect(says()).not.toContain(SENT);
  press();
  await vi.waitFor(() => expect(says()).toContain(SENT));
  expect(asked.map(([email]) => email)).toEqual([OWN, OWN]);
});
