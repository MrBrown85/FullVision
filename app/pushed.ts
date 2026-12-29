// The App Icon Count while FullVision is closed: the server pushes a new number to this device
// (supabase/functions/badge-push), and the service worker puts it on the icon, as today's sw.js does. A push says a number
// and nothing about a class.
import { fieldsOf, numberOf } from '../data-api/check.ts';

/** The browser's own, in a service worker. TypeScript's page types leave them out. */
interface Told extends Event {
  waitUntil(done: Promise<unknown>): void;
  /** Of a push. */
  readonly data: { json(): unknown } | null;
  /** Of a press on one. */
  readonly notification: Notification;
}
declare function addEventListener(name: 'push' | 'notificationclick', hear: (event: Told) => void): void;
declare const registration: ServiceWorkerRegistration;
declare const clients: {
  matchAll(which: { type: 'window' }): Promise<readonly { focus(): Promise<unknown> }[]>;
  openWindow(address: string): Promise<unknown>;
};

const ICON = '/icons/icon-192.png';

/** Always shows a notification, the newest in place of the last: an iPhone stops pushes that show nothing. */
async function show({ data }: Told): Promise<void> {
  const count = await Promise.resolve(data)
    .then(said => numberOf(fieldsOf(said?.json())['count']))
    .catch(() => null);
  const body = count === null ? '' : `${count} To Grade`;
  await registration.showNotification('FullVision', { body, tag: 'fv-count', icon: ICON, badge: ICON });
  if (count !== null) await (count ? navigator.setAppBadge(count) : navigator.clearAppBadge());
}

async function open(): Promise<void> {
  const [page] = await clients.matchAll({ type: 'window' });
  await (page ? page.focus() : clients.openWindow('/dashboard'));
}

addEventListener('push', event => event.waitUntil(show(event)));
addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(open());
});
