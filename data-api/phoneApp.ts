// Beside today's phone app on one site (scripts/build-new-site.sh), a teacher's phone opens that and never this app, until the
// phone app is on the new data layer. Which device is a phone is today's own rule (shared/device.js): an iPad is not one, and
// Switch to Desktop in the phone app brings a phone here.
import { fieldsOf } from './check.ts';
import { readDevice } from './devicePrefs.ts';

const PHONE_APP = '/teacher-mobile/';
const WIDEST_PHONE = 600;

export const hasPhoneApp = (): boolean =>
  fieldsOf(fieldsOf(globalThis)['__ENV'])['PHONE_APP'] === true &&
  Math.min(screen.width || Infinity, screen.height || Infinity) < WIDEST_PHONE &&
  readDevice('td-mobile-pref') !== 'desktop';

/** Where a signed-in teacher starts on this device. */
export const startPage = (): string => (hasPhoneApp() ? PHONE_APP : '/dashboard');
