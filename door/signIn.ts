// Signing in, as today. Only what the page finds as it opens differs: with nobody signed in, no class stays on this device.
import '../data-api/layer.ts';
import { fieldsOf } from '../data-api/check.ts';
import { arrive as todays, countUnsent, whoIsIn as whoTodays } from '../data-api/signIn.ts';
import { forgetClasses } from '../layer/browser-store.ts';
import { AppBadge } from '../shared/app-badge.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { session } from './session.ts';
import { openKeeping } from './setAside.ts';
import { sendTodays } from './todaysWaiting.ts';

export * from '../data-api/signIn.ts';

sendTodays();

/** What was left here too long goes, on this and every other page. One left open is still its teacher's being here. */
const letOldWorkGo = (): unknown =>
  document.visibilityState === 'visible' &&
  import('./keptTooLong.ts').then(kept => kept.letOldWorkGo()).catch(() => undefined); // the next time it opens
const HALF_A_DAY = 12 * 3_600_000;
if (document.readyState === 'complete') letOldWorkGo();
else window.addEventListener('load', letOldWorkGo, { once: true });
document.addEventListener('visibilitychange', letOldWorkGo);
setInterval(letOldWorkGo, HALF_A_DAY);

/** The server has just turned this device's sign-in down, though it may still look good here. Nobody is in by it: gone in
    with again, it would only come back to this page. Only until the form has been opened: the next sign-in is another. */
let isTurnedAway = session.wasTurnedAway();

/** The server ended the sign-in, or there never was one. With no internet it can't be told, and what is here stays. */
async function isNobodyIn(): Promise<boolean> {
  if (isTurnedAway) return true;
  const answer = await session.client()?.auth.getSession();
  return Boolean(answer && !fieldsOf(answer)['error'] && !answer.data.session);
}

async function forgetIfNobody(): Promise<void> {
  if (!(await isNobodyIn().catch(() => false))) return;
  AppBadge.clear(); // how much waits for a teacher who has gone is nobody else's to see
  await forgetClasses().catch(() => undefined); // the page opens all the same
}

export const arrive: typeof todays = async (...asks) => {
  await forgetIfNobody();
  if (isTurnedAway) {
    isTurnedAway = false;
    // The server may not hear of it. The form is there all the same, and signing in puts another in its place.
    await session
      .client()
      ?.auth.signOut({ scope: 'local' })
      .catch(() => undefined);
    if (!asks[0]) return { to: 'here' };
  }
  const came = await todays(...asks);
  sendTodays();
  return came;
};

export const whoIsIn: typeof whoTodays = async () => {
  await forgetIfNobody();
  const who = await whoTodays();
  sendTodays(); // the phone app signs in on its own page, and asks this next
  return who;
};

/** Whether today's app may have left a save here that Demo Mode would lose. It may, until its outbox has been read. */
function mayLoseTodays(): boolean {
  return countUnsent() > 0 || fieldsOf(v2Queue.stats())['loaded'] === false;
}

/** Demo Mode from the sign-in page. It asks only where something would be lost: the rest is kept for its teacher. */
export const startDemo = (askFirst: boolean): boolean => openKeeping(askFirst && mayLoseTodays());
