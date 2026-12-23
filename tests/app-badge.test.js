/**
 * The App Icon Count, PR 1 (docs/plans/badge-push-plan.md; DECISIONS, "The
 * App Icon Count"): shared/app-badge.ts puts the number on the icon and
 * holds the switch's states; shared/app-badge-teacher.ts sums To Grade over
 * the teacher's classes and draws the switch in the phone's Settings and the
 * desktop's account menu.
 *
 * The browser's parts are stand-ins here: navigator.setAppBadge and
 * clearAppBadge record what they were given, Notification answers with the
 * permission a test sets, and display-mode: standalone is what matchMedia
 * says. The class is the fixture tests/mobile-counts-from-grader-work.test.js
 * pins (5 to grade), seeded twice.
 */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { U, seedClass, clearClass, signIn } from './helpers/pin-save-paths.js';

const CID = U(1);
const CID2 = U(2);
const LAB = U(31);
const Q = U(41);
const IDS = Array.from({ length: 6 }, (_, i) => U(100 + i));

let icon; // what the stand-in navigator was told: numbers, and 'clear'
let permission;
let asked;
let standalone;
let wasDemo;

function device(o = {}) {
  icon = [];
  permission = o.permission || 'granted';
  asked = 0;
  standalone = o.standalone !== false;
  const nav = {
    userAgent: 'test',
    serviceWorker: {},
    standalone: false,
  };
  if (o.badge !== false) {
    nav.setAppBadge = n => {
      icon.push(n);
      if (o.rejects) return Promise.reject(new Error('no'));
      if (o.throws) throw new Error('no');
      return Promise.resolve();
    };
    nav.clearAppBadge = () => {
      icon.push('clear');
      return Promise.resolve();
    };
  }
  vi.stubGlobal('navigator', nav);
  if (o.notifications === false) {
    delete globalThis.Notification;
  } else {
    vi.stubGlobal('Notification', {
      get permission() {
        return permission;
      },
      requestPermission: () => {
        asked++;
        if (o.answer) permission = o.answer;
        return Promise.resolve(permission);
      },
    });
  }
  if (o.push === false) delete globalThis.PushManager;
  else vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('matchMedia', q => ({ matches: standalone && q === '(display-mode: standalone)' }));
}

function sub(sid, aid, at) {
  return {
    id: 'w' + sid.slice(-3) + aid.slice(-2),
    assessment_id: aid,
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: 'student',
    on_paper: false,
    note: null,
    sent_at: at,
    created_at: at,
    files: [{ id: 'f' + sid.slice(-3), page: 1, path: 'p.jpg', thumb_path: 'p-t.jpg', sha256: sid + aid }],
  };
}

// A class where `waiting` students sent the Lab and nobody has graded it.
function seed(cid, waiting) {
  const at = courseToday(cid) + 'T09:00:00Z';
  seedClass(cid, {
    students: IDS.map((id, i) => ({ id, firstName: 'S' + i, lastName: 'L' + i })),
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask questions' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: LAB, title: 'Lab', tagIds: [Q], date: '2026-10-20' }],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  saveDemoStudentWork(cid, {
    course: { send_work: true },
    assessments: [{ id: LAB, students_send: 'photos' }],
    submissions: IDS.slice(0, waiting).map(sid => sub(sid, LAB, at)),
  });
}

const turnedOn = () => localStorage.setItem(AppBadgeTeacher.KEY, '1');

/* The test setup's document hears nothing, so the teacher's file is run again
   on a page that does: its listeners (the switch, the background) are on it. */
let page;
let hidden = false;
beforeAll(() => {
  page = parseHTML('<!doctype html><html><body></body></html>');
  Object.defineProperty(page.document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
  const was = globalThis.document;
  globalThis.document = page.document;
  try {
    runInThisContext(appSource('shared/app-badge-teacher.ts'), { filename: 'shared/app-badge-teacher.ts' });
  } finally {
    globalThis.document = was;
  }
});

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  device();
  // The number this page last set is remembered; each test starts from none.
  AppBadge.clear();
  icon = [];
});
afterEach(() => {
  clearClass(CID);
  clearClass(CID2);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.unstubAllGlobals();
});

describe('AppBadge: the number on the icon', () => {
  it('sets the number, and 0 clears it', () => {
    AppBadge.set(4);
    AppBadge.set(0);
    AppBadge.set(7);
    expect(icon).toEqual([4, 'clear', 7]);
  });

  it('does not set the same number twice in a row', () => {
    AppBadge.set(3);
    AppBadge.set(3);
    expect(icon).toEqual([3]);
  });

  it('does nothing where the browser has no badge', () => {
    device({ badge: false });
    expect(() => AppBadge.set(4)).not.toThrow();
    expect(() => AppBadge.clear()).not.toThrow();
    expect(icon).toEqual([]);
  });

  it('does nothing while notifications are not allowed', () => {
    for (const p of ['default', 'denied']) {
      device({ permission: p });
      AppBadge.set(4);
      expect(icon).toEqual([]);
    }
  });

  it('never throws, whether the browser throws or refuses', async () => {
    device({ throws: true });
    expect(() => AppBadge.set(2)).not.toThrow();
    device({ rejects: true });
    expect(() => AppBadge.set(5)).not.toThrow();
    await Promise.resolve();
    // A refusal forgets the number, so the next try sets it again.
    AppBadge.set(5);
    expect(icon).toEqual([5, 5]);
  });
});

describe('AppBadge: where the switch is drawn', () => {
  it("only in the installed app, with notifications and the badge, and push for the teacher's", () => {
    expect(AppBadge.offered('teacher')).toBe(true);
    expect(AppBadge.offered('student')).toBe(true);
    device({ standalone: false });
    expect(AppBadge.offered('teacher')).toBe(false);
    expect(AppBadge.offered('student')).toBe(false);
    device({ notifications: false });
    expect(AppBadge.offered('teacher')).toBe(false);
    expect(AppBadge.offered('student')).toBe(false);
    device({ badge: false });
    expect(AppBadge.offered('teacher')).toBe(false);
    expect(AppBadge.offered('student')).toBe(false);
    // A student's number is never pushed, so their switch needs no push.
    device({ push: false });
    expect(AppBadge.offered('teacher')).toBe(false);
    expect(AppBadge.offered('student')).toBe(true);
  });

  it("iPhone's own standalone flag counts", () => {
    device({ standalone: false });
    navigator.standalone = true;
    expect(AppBadge.offered('teacher')).toBe(true);
  });
});

describe('AppBadge: turning it on and off', () => {
  it('on asks the permission and answers on', async () => {
    device({ permission: 'default', answer: 'granted' });
    await expect(AppBadge.turnOn()).resolves.toBe('on');
    expect(asked).toBe(1);
  });

  it('a no answers denied; a sheet closed without an answer answers off', async () => {
    device({ permission: 'default', answer: 'denied' });
    await expect(AppBadge.turnOn('teacher')).resolves.toBe('denied');
    device({ permission: 'default' });
    await expect(AppBadge.turnOn('student')).resolves.toBe('off');
  });

  it('off clears the number', async () => {
    AppBadge.set(6);
    await AppBadge.turnOff();
    expect(icon).toEqual([6, 'clear']);
  });

  it("says why when the phone has notifications off, and Demo Mode's limit", () => {
    expect(AppBadge.line({})).toBe('');
    expect(AppBadge.line({ demo: true })).toBe('Updates while FullVision is closed need a signed-in account.');
    device({ permission: 'denied' });
    expect(AppBadge.line({ demo: true })).toBe("Notifications are off for FullVision in your phone's Settings.");
    expect(AppBadge.line({ computer: true })).toBe("Notifications are off for FullVision in your browser's settings.");
  });
});

describe('the teacher: To Grade over every class', () => {
  it('is GraderWork.classWorkCounts summed over the classes', () => {
    seed(CID, 5);
    seed(CID2, 2);
    expect(GraderWork.classWorkCounts(CID).tograde).toBe(5);
    expect(GraderWork.classWorkCounts(CID2).tograde).toBe(2);
    expect(AppBadgeTeacher.toGrade()).toBe(7);
  });

  it('leaves out an archived class', () => {
    seed(CID, 5);
    seed(CID2, 2);
    COURSES[CID2].archived = true;
    expect(AppBadgeTeacher.toGrade()).toBe(5);
  });

  it('counts a class not loaded yet as 0, and none at all until one has loaded', () => {
    seed(CID, 5);
    seed(CID2, 2);
    // Signed in, a class is loaded once its load has finished (shared/data.ts isClassLoaded).
    const loaded = new Set();
    const was = window.isClassLoaded;
    window.isClassLoaded = cid => loaded.has(cid);
    try {
      expect(AppBadgeTeacher.toGrade()).toBe(null);
      loaded.add(CID);
      expect(AppBadgeTeacher.toGrade()).toBe(5);
      loaded.add(CID2);
      expect(AppBadgeTeacher.toGrade()).toBe(7);
    } finally {
      window.isClassLoaded = was;
    }
  });

  it('is put on the icon only while the switch is on', () => {
    seed(CID, 5);
    AppBadgeTeacher.sync();
    expect(icon).toEqual([]);
    turnedOn();
    AppBadgeTeacher.sync();
    expect(icon).toEqual([5]);
    // Turned off elsewhere (another tab, or sign-out's wipe): the next count clears it.
    localStorage.removeItem(AppBadgeTeacher.KEY);
    AppBadgeTeacher.sync();
    expect(icon).toEqual([5, 'clear']);
  });

  it('the phone counts every class when its Grade tab redraws its own count', () => {
    vi.useFakeTimers();
    try {
      seed(CID, 5);
      seed(CID2, 2);
      turnedOn();
      MGradePhotos.syncTabBadge(CID);
      vi.advanceTimersByTime(2000);
      expect(icon).toEqual([7]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts at once when the app goes into the background', () => {
    seed(CID, 5);
    turnedOn();
    hidden = true;
    vi.stubGlobal('document', page.document);
    try {
      page.document.dispatchEvent(new page.window.Event('visibilitychange'));
    } finally {
      hidden = false;
    }
    expect(icon).toEqual([5]);
  });

  it('a tap on the switch in the page turns it on', async () => {
    seed(CID, 5);
    page.document.body.innerHTML = AppBadgeTeacher.row('phone');
    const input = page.document.querySelector('input');
    input.checked = true;
    input.dispatchEvent(new page.window.Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(localStorage.getItem(AppBadgeTeacher.KEY)).toBe('1'));
    expect(icon).toEqual([5]);
  });
});

describe('the teacher: the App Icon Count switch', () => {
  const rowOf = where => parseHTML('<div>' + AppBadgeTeacher.row(where) + '</div>').document;

  it('is not drawn in a browser tab', () => {
    device({ standalone: false });
    expect(AppBadgeTeacher.row('phone')).toBe('');
    expect(AppBadgeTeacher.row('desktop')).toBe('');
  });

  it("is drawn in the installed app: its name, no grey sentence, and a switch that is off until it's turned on", () => {
    const d = rowOf('phone');
    expect(d.querySelector('label').textContent).toBe('App Icon Count');
    expect(d.querySelector('small')).toBeNull();
    const input = d.querySelector('input[role="switch"][data-app-badge="teacher"]');
    expect(input.hasAttribute('checked')).toBe(false);
    window.isDemoMode = () => false;
    expect(rowOf('phone').querySelector('[data-app-badge-line]').hasAttribute('hidden')).toBe(true);
    turnedOn();
    expect(rowOf('desktop').querySelector('input').hasAttribute('checked')).toBe(true);
  });

  it("says so under the switch when the phone has notifications off, and Demo Mode's limit", () => {
    device({ permission: 'denied' });
    expect(rowOf('phone').querySelector('[data-app-badge-line]').textContent).toBe(
      "Notifications are off for FullVision in your phone's Settings.",
    );
    device();
    expect(rowOf('phone').querySelector('[data-app-badge-line]').textContent).toBe(
      'Updates while FullVision is closed need a signed-in account.',
    );
    window.isDemoMode = () => false;
    expect(rowOf('phone').querySelector('[data-app-badge-line]').textContent).toBe('');
  });

  it('turned on, asks the permission, keeps the switch on and puts the number on the icon', async () => {
    seed(CID, 5);
    device({ permission: 'default', answer: 'granted' });
    const d = rowOf('phone');
    const input = d.querySelector('input');
    input.checked = true;
    await AppBadgeTeacher.flipped(input);
    expect(asked).toBe(1);
    expect(localStorage.getItem(AppBadgeTeacher.KEY)).toBe('1');
    expect(input.checked).toBe(true);
    expect(icon).toEqual([5]);
  });

  it('refused, goes back off with the plain line', async () => {
    device({ permission: 'default', answer: 'denied' });
    const d = rowOf('phone');
    const input = d.querySelector('input');
    input.checked = true;
    await AppBadgeTeacher.flipped(input);
    expect(input.checked).toBe(false);
    expect(localStorage.getItem(AppBadgeTeacher.KEY)).toBe(null);
    const line = d.querySelector('[data-app-badge-line]');
    expect(line.hidden).toBe(false);
    expect(line.textContent).toBe("Notifications are off for FullVision in your phone's Settings.");
  });

  it('turned off, clears the icon and forgets it', async () => {
    seed(CID, 5);
    turnedOn();
    AppBadgeTeacher.sync();
    const input = rowOf('desktop').querySelector('input');
    input.checked = false;
    await AppBadgeTeacher.flipped(input);
    expect(localStorage.getItem(AppBadgeTeacher.KEY)).toBe(null);
    expect(icon).toEqual([5, 'clear']);
  });

  it("is in the phone's Settings and the desktop's account menu", () => {
    expect(MSettingsSheet.html({ version: '1' })).toContain('data-app-badge="teacher"');
    expect(renderDock('dashboard')).toContain('data-app-badge="teacher"');
    device({ standalone: false });
    expect(MSettingsSheet.html({ version: '1' })).not.toContain('data-app-badge');
    expect(renderDock('dashboard')).not.toContain('data-app-badge');
  });
});

/* Push (PR 3 of the plan, in this PR): the site's worker's pushManager is a
   stand-in that records subscribe and unsubscribe, and the server is the
   recording Supabase client behind the data layer's real write path (the
   outbox, the idempotency key). */
describe('the teacher: push', () => {
  // The server's key as the browser holds it on a subscription.
  const serverKey = () => new Uint8Array(Buffer.from(AppBadge.VAPID_PUBLIC_KEY, 'base64url')).buffer;
  let push;
  let server;

  // A browser push subscription as PushSubscription.toJSON() gives it.
  function subscription(endpoint, key) {
    const sub = {
      endpoint,
      options: { applicationServerKey: key || serverKey() },
      toJSON: () => ({ endpoint, keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }),
      unsubscribe: () => {
        push.unsubscribed.push(endpoint);
        push.current = null;
        return Promise.resolve(true);
      },
    };
    return sub;
  }

  function withWorker() {
    push = { current: null, made: [], unsubscribed: [], n: 0 };
    const reg = {
      pushManager: {
        getSubscription: () => Promise.resolve(push.current),
        subscribe: opts => {
          push.made.push(opts);
          push.current = subscription(
            'https://fcm.googleapis.com/fcm/send/device-' + ++push.n,
            opts.applicationServerKey,
          );
          return Promise.resolve(push.current);
        },
      },
    };
    navigator.serviceWorker = { ready: Promise.resolve(reg) };
  }

  const pushCalls = () => server.sent().filter(([name]) => /push_subscription$/.test(name));
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 0));
  };

  beforeEach(() => {
    withWorker();
    window.isDemoMode = () => false;
    server = signIn();
  });
  afterEach(() => server.signOut());

  async function turnOnBySwitch() {
    const d = parseHTML('<div>' + AppBadgeTeacher.row('phone') + '</div>').document;
    const input = d.querySelector('input');
    input.checked = true;
    await AppBadgeTeacher.flipped(input);
    await settle();
    return input;
  }

  it("on subscribes with the server's key and saves the subscription, with an idempotency key", async () => {
    device({ permission: 'default', answer: 'granted' });
    withWorker();
    await turnOnBySwitch();
    expect(push.made).toHaveLength(1);
    expect(push.made[0].userVisibleOnly).toBe(true);
    // The key's bytes: 65, an uncompressed P-256 point.
    expect(Array.from(push.made[0].applicationServerKey)).toEqual(Array.from(new Uint8Array(serverKey())));
    expect(push.made[0].applicationServerKey).toHaveLength(65);
    expect(pushCalls()).toEqual([
      [
        'save_push_subscription',
        {
          p_endpoint: 'https://fcm.googleapis.com/fcm/send/device-1',
          p_p256dh: 'P'.repeat(87),
          p_auth: 'A'.repeat(22),
          p_idempotency_key: '<key>',
        },
      ],
    ]);
  });

  it('opened again with the same subscription told: nothing sent; changed or missing: subscribed and told again', async () => {
    server.fake.on('save_push_subscription', () => ({ data: { ok: true }, error: null }));
    await turnOnBySwitch();
    expect(localStorage.getItem(AppBadgeTeacher.SENT_KEY)).toContain('device-1');
    await AppBadgeTeacher.connect();
    expect(pushCalls()).toHaveLength(1);
    // The browser replaced it (pushsubscriptionchange in sw.js resubscribed).
    push.current = subscription('https://fcm.googleapis.com/fcm/send/device-new');
    await AppBadgeTeacher.connect();
    await settle();
    expect(pushCalls().map(c => c[1].p_endpoint)).toEqual([
      'https://fcm.googleapis.com/fcm/send/device-1',
      'https://fcm.googleapis.com/fcm/send/device-new',
    ]);
    // Gone altogether: subscribed again.
    push.current = null;
    await AppBadgeTeacher.connect();
    await settle();
    expect(push.made).toHaveLength(2);
    expect(pushCalls()).toHaveLength(3);
  });

  it('a subscription the server turned down is told again at the next open', async () => {
    server.fake.on('save_push_subscription', () => ({ data: { ok: false, error: 'too_many' }, error: null }));
    await turnOnBySwitch();
    expect(localStorage.getItem(AppBadgeTeacher.SENT_KEY)).toBe(null);
    await AppBadgeTeacher.connect();
    await settle();
    expect(pushCalls()).toHaveLength(2);
  });

  it('a subscription made with another key is replaced', async () => {
    push.current = subscription('https://fcm.googleapis.com/fcm/send/old', new Uint8Array(65).fill(9));
    await turnOnBySwitch();
    expect(push.unsubscribed).toEqual(['https://fcm.googleapis.com/fcm/send/old']);
    expect(pushCalls().map(c => c[1].p_endpoint)).toEqual(['https://fcm.googleapis.com/fcm/send/device-1']);
  });

  it('off unsubscribes and the server forgets this device', async () => {
    server.fake.on('save_push_subscription', () => ({ data: { ok: true }, error: null }));
    const input = await turnOnBySwitch();
    input.checked = false;
    await AppBadgeTeacher.flipped(input);
    await settle();
    expect(push.unsubscribed).toEqual(['https://fcm.googleapis.com/fcm/send/device-1']);
    expect(pushCalls()[1]).toEqual([
      'delete_push_subscription',
      { p_endpoint: 'https://fcm.googleapis.com/fcm/send/device-1', p_idempotency_key: '<key>' },
    ]);
    expect(localStorage.getItem(AppBadgeTeacher.SENT_KEY)).toBe(null);
  });

  it('switched off, but not yet unsubscribed when the app closed: sign-out ends it', async () => {
    server.fake.on('save_push_subscription', () => ({ data: { ok: true }, error: null }));
    const input = await turnOnBySwitch();
    const asked = vi.spyOn(AppBadge, 'pushUnsubscribe').mockReturnValueOnce(new Promise(() => {}));
    input.checked = false;
    void AppBadgeTeacher.flipped(input);
    await AppBadgeTeacher.signingOut();
    expect(push.unsubscribed).toEqual(['https://fcm.googleapis.com/fcm/send/device-1']);
    asked.mockRestore();
  });

  it('sign-out takes this device off push and clears the icon', async () => {
    await turnOnBySwitch();
    AppBadge.set(3);
    await AppBadgeTeacher.signingOut();
    await settle();
    expect(push.unsubscribed).toEqual(['https://fcm.googleapis.com/fcm/send/device-1']);
    expect(pushCalls().map(c => c[0])).toEqual(['save_push_subscription', 'delete_push_subscription']);
    expect(icon[icon.length - 1]).toBe('clear');
  });

  it('sign-out asks the browser for no subscription where the switch was never on', async () => {
    const asked = vi.spyOn(AppBadge, 'pushUnsubscribe');
    await AppBadgeTeacher.signingOut();
    expect(asked).not.toHaveBeenCalled();
    // One the server was told of is still taken off, with notifications since turned off for the site.
    localStorage.setItem(AppBadgeTeacher.SENT_KEY, 'told');
    await AppBadgeTeacher.signingOut();
    expect(asked).toHaveBeenCalledOnce();
    asked.mockRestore();
  });

  it('Demo Mode subscribes nothing and tells no server', async () => {
    window.isDemoMode = () => true;
    await turnOnBySwitch();
    await AppBadgeTeacher.connect();
    await AppBadgeTeacher.signingOut();
    expect(push.made).toEqual([]);
    expect(pushCalls()).toEqual([]);
  });

  it('switched off, opening the app subscribes nothing', async () => {
    await AppBadgeTeacher.connect();
    expect(push.made).toEqual([]);
    expect(pushCalls()).toEqual([]);
  });
});
