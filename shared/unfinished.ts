// @ts-check
/* unfinished.ts — what a teacher has begun on this device and not finished or sent. Nothing else holds it, so it outlasts
   Demo Mode and a sign-in that ends by itself. When someone else signs in, door/setAside.ts puts it by under its teacher's
   name. Sign Out removes it (shared/supabase.ts _clearDeviceData). */

/** How the name of each begins. The last six are today's app's own, from before the switch. */
export const UNFINISHED: readonly string[] = [
  'gb-bulletins-draft-',
  'gb-reflection-draft-',
  'gb-new-class',
  'gb-bulletins-pending-',
  'gb-bulletins-returned-',
  'gb-handout-uploads',
  'gb-work-uploads',
  'gb-quiz-unsent-',
  'gb-quiz-pictures-',
];

/** The sign-in has ended: what goes is the classes. What is unfinished stays, and whose it is: the last teacher here. */
export const goesWithSignIn = (key: string): boolean =>
  /^gb[-_]/.test(key) && key !== 'gb-owner' && !UNFINISHED.some(start => key.startsWith(start));

/** Where the outbox puts one teacher's saves by, and then whose they are (outbox-aside.ts). */
export const ASIDE = 'fv-outbox-aside-';
/** Sign Out takes this device's data with it, but not what another teacher has yet to send. */
export const isAside = (key: string): boolean => key.startsWith(ASIDE);
