import { countUnsent } from '../data-api/signIn.ts';
import type { Question } from '../ui/useQuestion.tsx';

const DEMO = {
  title: 'Open Demo Mode',
  message:
    'Demo Mode opens a sample Science 8 class on this device and clears the FullVision data stored on it. ' +
    'Classes saved to your account are not changed. ' +
    'To return to your account, choose Sign Out in the account menu, then sign in.',
  yes: 'Open Demo Mode',
};

function lost(unsent: number): string {
  if (!unsent) return '';
  const changes = unsent === 1 ? '1 change on this device has' : `${unsent} changes on this device have`;
  return ` ${changes} not been sent to your account and will be lost.`;
}

/** Asked before Demo Mode clears this device. Red where changes the account hasn't had would go with it. */
export async function demoQuestion(): Promise<Question> {
  const unsent = await countUnsent();
  return { ...DEMO, message: DEMO.message + lost(unsent), isDanger: unsent > 0 };
}
