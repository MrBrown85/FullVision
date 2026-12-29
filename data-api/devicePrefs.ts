// What this device alone remembers: how large the reports are shown, and which tips have been read. Never sent anywhere,
// under the names today's app has for them. With storage off, each lasts until the page is reloaded.
import { noteChoice } from './changes.ts';
import { passOn } from './passOn.ts';

type DeviceKey =
  'gb-report-zoom-one' | 'gb-report-zoom-all' | 'fv-one-words-tip' | 'fv-legal-print-quiet' | 'td-mobile-pref';

const now = new Map<DeviceKey, string | null>();

/** Null when nothing was kept. */
export function readDevice(key: DeviceKey): string | null {
  const kept = now.get(key);
  if (kept !== undefined) return kept;
  try {
    // oxlint-disable-next-line no-restricted-globals -- this is the door's own place for it
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function keepOnDevice(key: DeviceKey, value: string | null): void {
  passOn('keepOnDevice', key, value);
  now.set(key, value);
  try {
    // oxlint-disable-next-line no-restricted-globals -- this is the door's own place for it
    if (value === null) localStorage.removeItem(key);
    // oxlint-disable-next-line no-restricted-globals -- this is the door's own place for it
    else localStorage.setItem(key, value);
  } catch {
    // Storage is off or full.
  }
  noteChoice();
}
