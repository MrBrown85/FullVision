// Signing in, as today. Only what the page finds as it opens differs: with nobody signed in, no class stays on this device.
import '../data-api/layer.ts';
import { fieldsOf } from '../data-api/check.ts';
import { arrive as todays, whoIsIn as whoTodays } from '../data-api/signIn.ts';
import { forgetClasses } from '../layer/browser-store.ts';
import { session } from './session.ts';
import { sendTodays } from './todaysWaiting.ts';

export * from '../data-api/signIn.ts';

sendTodays();

/** The server ended the sign-in, or there never was one. With no internet it can't be told, and what is here stays. */
async function isNobodyIn(): Promise<boolean> {
  const answer = await session.client()?.auth.getSession();
  return Boolean(answer && !fieldsOf(answer)['error'] && !answer.data.session);
}

async function forgetIfNobody(): Promise<void> {
  // Nor is it anyone the server won't have: left here, their sign-in would go straight back in, and round again.
  if (session.wasTurnedAway()) await session.client()?.auth.signOut({ scope: 'local' });
  if (await isNobodyIn().catch(() => false)) await forgetClasses().catch(() => undefined); // the page opens all the same
}

export const arrive: typeof todays = async (...asks) => {
  await forgetIfNobody();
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
