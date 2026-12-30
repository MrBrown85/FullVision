/** Tests of the old computer app (teacher/), from tests/app-badge.test.js. They go with it. */
import './setup.js';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

/* An app with the badge, notifications and push, installed or in a browser's tab. */
function device(standalone) {
  vi.stubGlobal('navigator', {
    userAgent: 'test',
    serviceWorker: {},
    standalone: false,
    setAppBadge: () => Promise.resolve(),
    clearAppBadge: () => Promise.resolve(),
  });
  vi.stubGlobal('Notification', { permission: 'granted' });
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('matchMedia', q => ({ matches: standalone && q === '(display-mode: standalone)' }));
}

it("the App Icon Count switch is in the desktop's account menu, in the installed app alone", () => {
  device(true);
  expect(renderDock('dashboard')).toContain('data-app-badge="teacher"');
  device(false);
  expect(renderDock('dashboard')).not.toContain('data-app-badge');
});
