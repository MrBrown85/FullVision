// Who is signed in, and signing out. Only leaving differs from data-api/account.ts: what this device keeps goes with them.
import '../data-api/layer.ts';
import { leaveDemo, unsentWords } from '../data-api/account.ts';
import { sendHeld } from '../data-api/heldSave.ts';
import { forgetAccount } from '../layer/browser-store.ts';
import { deleteForGood } from './deletedObservation.ts';
import { isDemo } from './open.ts';
import { layer } from './parts.ts';
import { takeBackNow } from './returns.ts';
import { countWaiting } from './saving.ts';
import { sendNow, stopSending } from './sending.ts';
import { session } from './session.ts';

export * from '../data-api/account.ts';

/** Signs out of this device and goes to the sign-in page, or stops and says what would be lost: ask, then `force` it. */
export async function signOut(force: boolean): Promise<string | null> {
  deleteForGood();
  sendHeld();
  if (isDemo()) {
    stopSending();
    await (await import('./demo.ts')).forgetDemo();
    return leaveDemo('/login.html', force);
  }
  takeBackNow();
  const { teacher } = layer();
  if (countWaiting()) await sendNow().catch(() => undefined); // what couldn't go is counted next
  const problem = force ? null : unsentWords(countWaiting());
  if (problem) return problem;
  stopSending();
  if (teacher) await forgetAccount(teacher);
  await session.signOut({ force: true });
  return null;
}
