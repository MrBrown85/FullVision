// The App Icon Count: To Grade over every class that isn't archived, on the installed app's icon. When it is counted, where
// the switch is kept and what the server is told are today's app's (shared/app-badge-teacher.ts). The Mac keeps its own switch, and asks only for the number.
import './layer.ts';
import { AppBadgeTeacher } from '../shared/app-badge-teacher.ts';
import { AppBadge } from '../shared/app-badge.ts';
import { preloadClasses } from '../shared/data-class-loading.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { tellData } from '../shared/data-heard.ts';

/** Whether it is on. Null where an icon can't have a number, as in a browser tab. */
export const readIconCount = (): boolean | null => (AppBadge.offered('teacher') ? AppBadgeTeacher.on() === true : null);

/** Why it can't be turned on, or what it can't do. Often ''. */
export const readIconCountLimit = (on: 'computer' | 'phone' = 'computer'): string =>
  AppBadge.line({ demo: inDemoMode(), computer: on === 'computer' });

/** Loads the classes not opened yet, which count only then. Each is counted as it arrives. */
export async function countEveryClass(): Promise<void> {
  if (AppBadgeTeacher.on()) await preloadClasses();
}

/** The icon's number again, a moment from now. For a page whose own count may have moved with no press. */
export const countSoon = (): void => AppBadgeTeacher.soon();

/** Turning it on asks to allow notifications, so only a press may. */
export async function turnIconCount(isOn: boolean): Promise<void> {
  await AppBadgeTeacher.turn(isOn, () => tellData('saving'));
  await countEveryClass();
}

/** The number itself, once every class has loaded. Null while none has. */
export async function countToGrade(): Promise<number | null> {
  await preloadClasses();
  return AppBadgeTeacher.toGrade();
}
