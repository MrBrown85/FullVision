/** Tests of the old computer app (teacher/), from tests/auto-update.test.js. They go with it. */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = appSource(resolve(root, 'shared/auto-update.ts'));

describe('quiet reload after a deploy', () => {
  var originalDocument;
  var originalLocation;
  var originalQueue;
  var swListeners;
  var docListeners;
  var fields;
  var dialogOpen;
  var queueStats;

  function field(tag, opts) {
    var el = Object.assign({ tagName: tag, type: 'text', className: '', value: '', defaultValue: '' }, opts || {});
    fields.push(el);
    return el;
  }

  // Loads the module as a page would. hadController: the page was already
  // run by a service worker when it loaded (false on a first visit).
  function openTab(hadController) {
    swListeners = {};
    Object.defineProperty(globalThis.navigator, 'serviceWorker', {
      value: {
        controller: hadController ? {} : null,
        addEventListener: (type, fn) => (swListeners[type] = fn),
        getRegistration: () => Promise.resolve({ update: () => Promise.resolve() }),
      },
      configurable: true,
      writable: true,
    });
    runInThisContext(source, { filename: 'shared/auto-update.ts' });
  }

  function newVersionTakesOver() {
    swListeners.controllerchange();
  }

  function setVisibility(state) {
    document.visibilityState = state;
    (docListeners.visibilitychange || []).forEach(fn => fn());
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-16T09:00:00Z'));
    originalDocument = globalThis.document;
    originalLocation = globalThis.location;
    originalQueue = window.v2Queue;
    docListeners = {};
    fields = [];
    dialogOpen = false;
    queueStats = { queued: 0, deadLettered: 0, flushing: false };
    globalThis.document = {
      visibilityState: 'visible',
      activeElement: null,
      body: {},
      getElementById: () => null,
      addEventListener: (type, fn) => (docListeners[type] = docListeners[type] || []).push(fn),
      querySelector: () => (dialogOpen ? {} : null),
      querySelectorAll: () => fields,
    };
    document.activeElement = document.body;
    globalThis.location = { reload: vi.fn() };
    window.v2Queue = { stats: () => queueStats };
    delete window.ReportQuestionnaire;
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    globalThis.document = originalDocument;
    globalThis.location = originalLocation;
    window.v2Queue = originalQueue;
    delete window.ReportQuestionnaire;
    delete globalThis.navigator.serviceWorker;
  });

  it('does not reload while a report narrative has unsaved changes', () => {
    openTab(true);
    document.visibilityState = 'hidden';
    window.ReportQuestionnaire = { tqNarrativeDirty: true };
    newVersionTakesOver();
    expect(location.reload).not.toHaveBeenCalled();
  });
});
