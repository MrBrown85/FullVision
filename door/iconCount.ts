// The App Icon Count: To Grade over every class that isn't archived, on the installed app's icon, as the Dashboard counts
// it. The switch is kept on this device. The icon keeps its last number while the app is closed: the server is told where to
// send this device its count, and sends none now (docs/ARCHITECTURE.md).
import { AppBadge } from '../shared/app-badge.ts';
import { noteChoice, onChange } from './changes.ts';
import { keepHere, readHere } from './device.ts';
import { bring, isDemo, isHere } from './open.ts';
import { layer } from './parts.ts';
import { pushes } from './session.ts';
import { classCounts } from './workCounts.ts';

const KEY = 'fv-app-badge';
/** Where the server last agreed to send this device's count. */
const TOLD = 'fv-app-badge-sent';
/** Long enough for many changes in a row to count once. */
const SOON = 1500;

const isOn = (): boolean => AppBadge.canBadge() && AppBadge.isOn(readHere(KEY) === '1');

/** Whether it is on. Null where an icon can't have a number, as in a browser tab. */
export const readIconCount = (): boolean | null => (AppBadge.offered('teacher') ? isOn() : null);

/** Why it can't be turned on, or what it can't do. Often ''. */
export const readIconCountLimit = (on: 'computer' | 'phone' = 'computer'): string =>
  AppBadge.line({ demo: isDemo(), computer: on === 'computer' });

const inUse = () =>
  layer()
    .classes.read()
    .filter(({ isArchived }) => !isArchived)
    .map(({ id }) => id);

/** Null while no class is here. */
function toGrade(): number | null {
  const here = inUse().filter(isHere);
  const counts = here.flatMap(id => classCounts(id).map(each => each.toGrade));
  return here.length ? counts.reduce((sum, each) => sum + each, 0) : null;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let isWatching = false;
let isLeaving = false;

function show(): void {
  clearTimeout(timer);
  timer = undefined;
  if (isLeaving) return;
  const count = isOn() ? toGrade() : null;
  if (count !== null) AppBadge.set(count);
}

/** Counted again a moment after anything changes, and at once as the app goes into the background, when the icon is what
    is seen. */
function watch(): void {
  if (isWatching) return;
  isWatching = true;
  onChange(() => {
    if (isOn()) timer ??= setTimeout(show, SOON);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') show();
  });
}

const bringAll = async (): Promise<void> => {
  for (const id of inUse()) await bring(id).catch(() => undefined); // one that won't come isn't counted
};

async function tellServer(): Promise<void> {
  if (isDemo()) return;
  const place = AppBadge.subscriptionOf(await AppBadge.pushSubscription(true));
  const words = place ? `${place.endpoint} ${place.p256dh} ${place.auth}` : '';
  if (!place || readHere(TOLD) === words) return;
  if (await pushes.add(place)) keepHere(TOLD, words);
}

/** The browser ends it, and the server is told to forget it. One that never hears stops when it is next sent to. */
async function endPush(): Promise<void> {
  const place = AppBadge.subscriptionOf(await AppBadge.pushUnsubscribe());
  if (place) await pushes.drop(place.endpoint);
}

/** Loads the classes not opened yet, which count only then. */
export async function countEveryClass(): Promise<void> {
  if (!isOn()) return AppBadge.clear();
  watch();
  tellServer().catch(() => undefined); // it is told again the next time
  await bringAll();
  show();
}

/** The icon's number again, a moment from now: `watch` hears every change already. */
export const countSoon = (): void => undefined;

/** Turning it on asks to allow notifications, so only a press may. */
export async function turnIconCount(to: boolean): Promise<void> {
  const isAllowed = to && (await AppBadge.turnOn()) === 'on';
  keepHere(KEY, isAllowed ? '1' : '');
  if (!to) await AppBadge.turnOff();
  noteChoice();
  await countEveryClass();
}

/** Milliseconds signing out waits for the browser to end a push. */
const LONGEST = 3000;

/** Signing out: how much waits for a teacher is nobody else's to see. The number goes, and no count begun before puts it back,
    nor a push this device asked for before the switch. The page is loaded again after it. */
export async function forgetCount(): Promise<void> {
  isLeaving = true;
  AppBadge.clear();
  if (readHere(KEY) !== '1' && !readHere(TOLD)) return; // it asked for none
  const late = new Promise<void>(resolve => {
    setTimeout(resolve, LONGEST);
  });
  await Promise.race([endPush().catch(() => undefined), late]);
}

/** The number itself, once every class has loaded. Null while none has. */
export async function countToGrade(): Promise<number | null> {
  await bringAll();
  return toGrade();
}
