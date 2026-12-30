/**
 * A teacher with one computer sees no change in what Class Settings sends,
 * but for three things the stale-settings fix set out to change.
 *
 * tests/helpers/settings-session.js runs one sitting in Class Settings
 * (open the app, change every setting, save categories, copy a grading
 * setup, work with no connection and come back, reload, reopen) and logs
 * every request. tests/fixtures/settings-session-main.json is the same
 * sitting on the commit before the fix, pressed in the old computer app
 * (scripts/settings-session-main-log.mjs wrote it, and can't again: that
 * commit has none of the new app's savers). This test walks the two side by
 * side.
 *
 * Allowed, and nothing else:
 *   - an update_course with fewer keys, the ones left out being keys that
 *     only repeated what the server already held;
 *   - no update_course at all for a save that changed nothing;
 *   - one list_categories read before a save_categories.
 *
 * With FV_SESSION_LOG set, the test only writes its log there.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { compareLogs, runSession } from './helpers/settings-session.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const recordTo = process.env.FV_SESSION_LOG;
// Three loads in the sitting: open, reload, reopen.
const WORK_READS = 3;
const OLD_PAGE_READS = ['list_course_guardians', 'list_questionnaire_templates', 'list_course_questionnaires'];

describe('one computer, one sitting in Class Settings', () => {
  it.runIf(recordTo)('writes what this commit sends', async () => {
    const run = await runSession();
    writeFileSync(recordTo, JSON.stringify(run));
    expect(run.log.length).toBeGreaterThan(20);
  });

  it.skipIf(recordTo)('sends what it sent before the fix, but for the three things the fix changed', async () => {
    const main = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/settings-session-main.json'), 'utf-8'));
    const run = await runSession();
    // Opening the class notes it as opened, once a day on this device
    // (migrations/2026111704). That request is new and is not a setting.
    const opened = run.log.filter(e => e.name === 'note_course_opened');
    expect(opened.length).toBe(1);
    run.log = run.log.filter(e => e.name !== 'note_course_opened');
    // Pin moved (Add Work for the Class, offered in every class): every load
    // of the class reads its work, Send Work on or off (was: none). Not a setting.
    const workReads = run.log.filter(e => e.name === 'list_course_submissions_since');
    expect(workReads.length).toBe(WORK_READS);
    run.log = run.log.filter(e => e.name !== 'list_course_submissions_since');
    // Pin moved (the server move, step 1): every load of the class also reads its goal dates and its
    // self-assessments, inside the load (was: read beside the older load only). Not a setting.
    const RECORD_READS = ['list_course_goal_dates', 'list_course_core_self_assessments'];
    RECORD_READS.forEach(name => expect(run.log.filter(e => e.name === name).length, name).toBe(WORK_READS));
    run.log = run.log.filter(e => !RECORD_READS.includes(e.name));
    // update_course takes an idempotency key since 2026121501 (the recording
    // has none): every one carries it, and the rest is compared as before.
    const courseWrites = run.log.filter(e => e.name === 'update_course');
    expect(courseWrites.length).toBeGreaterThan(10);
    expect(courseWrites.filter(e => e.params.p_idempotency_key !== '<key>')).toEqual([]);
    courseWrites.forEach(e => delete e.params.p_idempotency_key);
    // Since 2026121601 an update_course also says how long ago the change was made (the newer change wins).
    courseWrites.forEach(e => {
      expect(typeof e.params.p_made_ms_ago).toBe('number');
      delete e.params.p_made_ms_ago;
    });
    // Since 2026121607 a category list goes over the version its load brought, with a key, so the read before it
    // (list_categories) is not sent; the version and the key are not settings.
    run.log
      .filter(e => /^(save|reorder)_categories$/.test(e.name))
      .forEach(e => {
        delete e.params.p_if_version;
        delete e.params.p_idempotency_key;
      });
    // Since 2026121607 the class's categories are read with the class (get_class_bundle), and Class Settings fills
    // its form from this device's copy: no list_categories read opens it, none comes before a save (the save is
    // checked by the version it goes over). Main read them at every open.
    expect(run.log.filter(e => e.name === 'list_categories')).toEqual([]);
    const mainReads = main.log.filter(e => e.name === 'list_categories');
    expect(mainReads.length).toBeGreaterThan(0);
    main.log = main.log.filter(e => e.name !== 'list_categories');
    // Every page reads the class's recordings with the class. The data layer here has all its files, as a page's has;
    // the recording was made without that one. Not a setting.
    expect(run.log.filter(e => e.name === 'list_course_recordings').length).toBe(WORK_READS);
    run.log = run.log.filter(e => e.name !== 'list_course_recordings');
    // The old computer app's Class Settings read these to draw its tabs, and the recording has them. The new one's
    // Class Settings asks for none of them as it opens, so they are left out of both sides. None is a save.
    expect(run.log.filter(e => OLD_PAGE_READS.includes(e.name))).toEqual([]);
    expect(main.log.filter(e => OLD_PAGE_READS.includes(e.name)).length).toBe(4);
    main.log = main.log.filter(e => !OLD_PAGE_READS.includes(e.name));
    const diff = compareLogs(main.log, run.log, main.start);

    expect(diff.notAllowed).toEqual([]);
    // The server ends the sitting holding the same class either way.
    expect(run.final).toEqual(main.final);
    expect(run.start).toEqual(main.start);

    // A change to the session, or to what a save sends, moves these: read
    // the lists before changing them. (42, 38 and 23 with the old page's own
    // four reads on both sides.)
    expect({
      requestsBefore: diff.requests.before,
      requestsNow: diff.requests.after,
      identical: diff.same,
      fewerKeys: diff.fewerKeys.length,
      notSent: diff.notSent.length,
      categoryRead: diff.categoryRead.length,
    }).toEqual({
      requestsBefore: 38,
      requestsNow: 34,
      identical: 19,
      fewerKeys: 15,
      notSent: 4,
      categoryRead: 0,
    });
    expect(diff.requests.before - diff.notSent.length + diff.categoryRead.length).toBe(diff.requests.after);

    // Every update_course now names the one setting its step changed; the
    // one with two is Copy Grading Setup, which changed two.
    const sent = run.log.filter(e => e.name === 'update_course').map(e => Object.keys(e.params.p_patch));
    expect(sent.filter(keys => keys.length !== 1)).toEqual([['round_percent', 'level_order']]);
    // Rule 6: only server ids reach the server. And never the outbox's mark.
    const ids = [];
    run.log.forEach(e => {
      if (!e.name) return;
      ['p_course_id', 'p_id'].forEach(k => k in e.params && ids.push(e.params[k]));
      (e.params.p_categories || []).forEach(c => 'id' in c && ids.push(c.id));
      (e.params.p_ids || []).forEach(v => ids.push(v));
    });
    expect(ids.length).toBeGreaterThan(20);
    expect(ids.filter(v => !UUID.test(String(v)))).toEqual([]);
    expect(JSON.stringify(run.log)).not.toContain('_changed_only');
  });
});
