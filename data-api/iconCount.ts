// The App Icon Count: To Grade over every class that isn't archived, on the installed app's icon. When it is counted, where
// the switch is kept and what the server is told are today's app's (shared/app-badge-teacher.ts). The Mac keeps its own switch, and asks only for the number.
import { AppBadge, AppBadgeTeacher, inDemoMode, preloadClasses, tellData } from './layer.ts';

/** Whether it is on. Null where an icon can't have a number, as in a browser tab. */
export const readIconCount = (): boolean | null => (AppBadge.offered('teacher') ? AppBadgeTeacher.on() === true : null);

/** Why it can't be turned on, or what it can't do. Often ''. */
export const readIconCountLimit = (): string => AppBadge.line({ demo: inDemoMode(), computer: true });

/** Loads the classes not opened yet, which count only then. Each is counted as it arrives. */
export async function countEveryClass(): Promise<void> {
  if (AppBadgeTeacher.on()) await preloadClasses();
}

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
