// Who is signed in, and signing out. Only leaving differs from data-api/account.ts: what this device keeps goes with them.
import '../data-api/layer.ts';
import { leaveDemo, unsentWords } from '../data-api/account.ts';
import { sendHeld } from '../data-api/heldSave.ts';
import { forgetAccount } from '../layer/browser-store.ts';
import { fieldsOf, numberOf } from '../data-api/check.ts';
import { countUnsent } from '../data-api/signIn.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';
import { deleteForGood } from './deletedObservation.ts';
import { forgetCount } from './iconCount.ts';
import { isDemo } from './open.ts';
import { layer } from './parts.ts';
import { takeBackNow } from './returns.ts';
import { countWaiting } from './saving.ts';
import { filesSent, sendNow, stopSending } from './sending.ts';
import { session } from './session.ts';
import { isHereNow } from './setAside.ts';
import { countGivenUp } from './todaysWaiting.ts';

export * from '../data-api/account.ts';
// Not today's, which takes the photos still waiting for today's tables too.
export { forgetClasses } from '../layer/browser-store.ts';

/** Signs out of this device and goes to the sign-in page, or stops and says what would be lost: ask, then `force` it. */
export async function signOut(force: boolean): Promise<string | null> {
  deleteForGood();
  sendHeld();
  if (isDemo()) {
    stopSending();
    await forgetCount();
    await (await import('./demo.ts')).forgetDemo();
    return leaveDemo('/login.html', force);
  }
  takeBackNow();
  const { teacher, countRefused } = layer();
  if (countWaiting()) {
    await sendNow().catch(() => undefined); // what couldn't go is counted next
    await filesSent();
  }
  // What the server turned down and this device keeps for the teacher would be lost too.
  const problem = force ? null : unsentWords(countWaiting() + (await countRefused()) + (await countTodays()));
  if (problem) return problem;
  stopSending();
  await forgetCount();
  if (teacher) await forgetAccount(teacher);
  if (teacher) isHereNow(teacher); // nothing of theirs is left to count the days of
  await session.signOut({ force: true });
  return null;
}

/** What today's app had yet to send from this device before the switch, once it has been tried: marks and other changes, and
    photos. Signing out would lose them. */
async function countTodays(): Promise<number> {
  await v2Queue.ready();
  if (countUnsent()) await v2Queue.flush().catch(() => undefined);
  return countUnsent() + countGivenUp() + (numberOf(fieldsOf(PhotoQueue.stats())['queued']) ?? 0);
}
