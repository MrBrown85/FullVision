import { countUnsent } from '../data-api/signIn.ts';
import type { Question } from '../ui/useQuestion.tsx';

const DEMO = {
  title: 'Open Demo Mode',
  message:
    'Demo Mode opens a sample Science 8 class on this device. Classes saved to your account are not changed. ' +
    'To return to your account, choose Sign Out in the account menu, then sign in.',
  yes: 'Open Demo Mode',
};

function lost(unsent: number): string {
  if (!unsent) return '';
  const changes = unsent === 1 ? '1 change on this device has' : `${unsent} changes on this device have`;
  return ` ${changes} not been sent to your account and will be lost.`;
}

/** Asked before Demo Mode opens. Red where changes the old app had yet to send would be lost. */
export function demoQuestion(): Question {
  const unsent = countUnsent();
  return { ...DEMO, message: DEMO.message + lost(unsent), isDanger: unsent > 0 };
}
