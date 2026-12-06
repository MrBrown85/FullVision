import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass, TEST_PREFIX } from '../helpers/course.js';

/**
 * Class structure, part 1: the learning map's deletes and edits, putting a
 * competency back, folder edits, the teacher's own competency wording, and
 * custom tags removed in a later session.
 *
 * Production write path (shared/data-learning-map.js, what Class Settings'
 * Competencies tab calls): the screen changes the class's learning map and
 * calls saveLearningMap, which sends only what changed:
 *   a folder added or edited       → upsert_competency_group
 *   a folder taken out of the map  → delete_competency_group
 *   a subject taken out            → delete_subject
 *   a standard taken out           → delete_section
 *   a competency under a standard  → delete_tag
 * removeCompetencies / restoreCompetency (Remove and Put Back on the
 * Competencies tab) → remove_section / restore_section.
 * saveCompetencyDescriptors (a teacher's own level wording in the rubric
 * form) → save_competency_descriptors.
 * removeCustomTag, in a session that did not make the tag, has no id for it
 * and falls back to delete_custom_tag_by_label.
 *
 * Not tested here, because no screen calls them (the map is ordered by the
 * display_order each upsert carries): reorder_subjects, reorder_sections,
 * reorder_tags, reorder_competency_groups. See the pull request.
 *
 * Competency wording belongs to the teacher, not a class, so archiving the
 * test classes leaves it: every key made here starts with TEST_PREFIX and
 * is forgotten by the test that made it; any a failed run left are
 * forgotten before each test.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test.describe('Class structure: learning map — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
    await forgetLeftoverDescriptors(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** Wording a failed run left behind, forgotten the way the rubric form forgets it. */
  async function forgetLeftoverDescriptors(page) {
    await page.evaluate(async prefix => {
      if (window.loadCompetencyDescriptors) await window.loadCompetencyDescriptors();
      const bank = window.getCompetencyDescriptors();
      const entries = [];
      Object.keys(bank).forEach(key => {
        if (!key.startsWith(prefix)) return;
        Object.keys(bank[key]).forEach(level => entries.push({ key, level: Number(level), text: '' }));
      });
      if (entries.length) {
        window.saveCompetencyDescriptors(entries);
        await window.waitForPendingSyncs(15_000);
      }
    }, TEST_PREFIX);
  }

  /**
   * A class with a map the way Class Settings builds one: two folders, two
   * subjects, and standards (a section with its competency, which share an id
   * until the server gives each its own). Saved in one go, then waited for
   * until every row has its server id. Returns the server ids by name.
   */
  async function seedMap(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`struct-${suffix}`));
    await openClass(page, courseId);
    await page.evaluate(async cid => {
      const map = window.ensureCustomLearningMap(cid);
      const std = (id, name, subject, groupId) => ({
        id,
        subject,
        name,
        shortName: name,
        color: '#336699',
        groupId,
        _custom: true,
        tags: [{ id, label: name, text: '', color: '#336699', subject, name, shortName: name, i_can_statements: [] }],
      });
      map.competencyGroups = [
        { id: 'grp_a', name: 'Folder A', color: '#aa3300', sortOrder: 0, displayOrder: 0, countsAsOne: true },
        { id: 'grp_b', name: 'Folder B', color: '#0033aa', sortOrder: 1, displayOrder: 1, countsAsOne: true },
      ];
      map.subjects = [
        { id: 'sub_a', name: 'Subject A', color: '#336699', sortOrder: 0, displayOrder: 0 },
        { id: 'sub_b', name: 'Subject B', color: '#996633', sortOrder: 1, displayOrder: 1 },
      ];
      map.sections = [
        std('sec_a1', 'Standard A1', 'sub_a', 'grp_a'),
        std('sec_a2', 'Standard A2', 'sub_a', 'grp_a'),
        std('sec_b1', 'Standard B1', 'sub_b', 'grp_b'),
      ];
      window.saveLearningMap(cid, map);
    }, courseId);
    await waitForServerIds(page, courseId);
    return { courseId, ...(await namedIds(page, courseId)) };
  }

  /** Until every row of the live map has a server id and the save has drained. */
  async function waitForServerIds(page, courseId) {
    await page.waitForFunction(
      cid => {
        const map = window.getLearningMap(cid);
        const ok = id => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id || '');
        return (
          (map.competencyGroups || []).every(g => ok(g.id)) &&
          (map.subjects || []).every(s => ok(s.id)) &&
          (map.sections || []).every(s => ok(s.id) && (s.tags || []).every(t => ok(t.id)))
        );
      },
      courseId,
      { timeout: 20_000 },
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
  }

  /** Server ids by name, from the live map. */
  async function namedIds(page, courseId) {
    return page.evaluate(cid => {
      const map = window.getLearningMap(cid);
      const byName = list => Object.fromEntries((list || []).map(x => [x.name, x.id]));
      const tags = {};
      (map.sections || []).forEach(s => (s.tags || []).forEach(t => (tags[t.label] = t.id)));
      return {
        groups: byName(map.competencyGroups),
        subjects: byName(map.subjects),
        sections: byName(map.sections),
        tags,
      };
    }, courseId);
  }

  /** What the server holds for the class's map. */
  async function mapRows(page, courseId) {
    return page.evaluate(async cid => {
      const sb = window._supabase;
      const read = async (q, what) => {
        const r = await q;
        if (r.error) throw new Error(what + ' read: ' + r.error.message);
        return r.data;
      };
      return {
        groups: await read(
          sb
            .from('competency_group')
            .select('id, name, color, display_order, counts_as_one')
            .eq('course_id', cid)
            .order('display_order'),
          'competency_group',
        ),
        subjects: await read(
          sb.from('subject').select('id, name, color, display_order').eq('course_id', cid).order('display_order'),
          'subject',
        ),
        sections: await read(
          sb
            .from('section')
            .select('id, name, subject_id, competency_group_id, removed_at')
            .eq('course_id', cid)
            .order('name'),
          'section',
        ),
        tags: await read(
          sb.from('tag').select('id, label, section_id, section!inner(course_id)').eq('section.course_id', cid),
          'tag',
        ),
      };
    }, courseId);
  }

  const names = rows => rows.map(r => r.name || r.label).sort();

  /** The screen's change to the map, then its save. */
  function changeMap(page, courseId, edit) {
    return page.evaluate(
      ({ cid, edit }) => {
        const map = window.getLearningMap(cid);
        // eslint-disable-next-line no-new-func
        new Function('map', edit)(map);
        return window.saveLearningMap(cid, map);
      },
      { cid: courseId, edit },
    );
  }

  test('Seeded map reaches the database with every row', async ({ page }) => {
    const ctx = await seedMap(page, 'seed');
    for (const id of [...Object.values(ctx.groups), ...Object.values(ctx.subjects), ...Object.values(ctx.sections)]) {
      expect(id).toMatch(UUID);
    }
    await cycle(page, ctx.courseId);
    const rows = await mapRows(page, ctx.courseId);
    expect(names(rows.groups)).toEqual(['Folder A', 'Folder B']);
    expect(names(rows.subjects)).toEqual(['Subject A', 'Subject B']);
    expect(names(rows.sections)).toEqual(['Standard A1', 'Standard A2', 'Standard B1']);
    expect(names(rows.tags)).toEqual(['Standard A1', 'Standard A2', 'Standard B1']);
  });

  test('Delete a competency under a standard — delete_tag', async ({ page }) => {
    const ctx = await seedMap(page, 'del-tag');
    // A second competency under Standard A1, saved, then taken out again.
    await changeMap(
      page,
      ctx.courseId,
      `map.sections.find(s => s.name === 'Standard A1').tags.push({ id: 'tag_extra', label: 'Extra Competency', text: '', i_can_statements: [] });`,
    );
    await waitForServerIds(page, ctx.courseId);
    let rows = await mapRows(page, ctx.courseId);
    expect(names(rows.tags), 'the extra competency was saved').toContain('Extra Competency');

    await changeMap(
      page,
      ctx.courseId,
      `const s = map.sections.find(s => s.name === 'Standard A1'); s.tags = s.tags.filter(t => t.label !== 'Extra Competency');`,
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, ctx.courseId);
    rows = await mapRows(page, ctx.courseId);
    expect(names(rows.tags), 'only the extra competency is gone').toEqual([
      'Standard A1',
      'Standard A2',
      'Standard B1',
    ]);
    expect(names(rows.sections), 'its standard stays').toContain('Standard A1');
  });

  test('Delete a standard — delete_section', async ({ page }) => {
    const ctx = await seedMap(page, 'del-section');
    await changeMap(page, ctx.courseId, `map.sections = map.sections.filter(s => s.name !== 'Standard A2');`);
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, ctx.courseId);
    const rows = await mapRows(page, ctx.courseId);
    expect(names(rows.sections)).toEqual(['Standard A1', 'Standard B1']);
    expect(names(rows.tags), 'its competency goes with it').toEqual(['Standard A1', 'Standard B1']);
    expect(names(rows.subjects), 'the subject stays').toEqual(['Subject A', 'Subject B']);
  });

  test('Delete a folder — delete_competency_group', async ({ page }) => {
    const ctx = await seedMap(page, 'del-group');
    await changeMap(
      page,
      ctx.courseId,
      `map.competencyGroups = map.competencyGroups.filter(g => g.name !== 'Folder B');
       map.sections.forEach(s => { if (s.groupId === ${JSON.stringify(ctx.groups['Folder B'])}) { s.groupId = null; delete s.competencyGroupId; } });`,
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, ctx.courseId);
    const rows = await mapRows(page, ctx.courseId);
    expect(names(rows.groups)).toEqual(['Folder A']);
    const b1 = rows.sections.find(s => s.name === 'Standard B1');
    expect(b1, 'its standard stays').toBeTruthy();
    expect(b1.competency_group_id, 'and is no longer in a folder').toBeNull();
    expect(rows.sections.find(s => s.name === 'Standard A1').competency_group_id).toBe(ctx.groups['Folder A']);
  });

  test('Delete a subject with its standards — delete_subject', async ({ page }) => {
    const ctx = await seedMap(page, 'del-subject');
    await changeMap(
      page,
      ctx.courseId,
      `map.subjects = map.subjects.filter(s => s.name !== 'Subject B');
       map.sections = map.sections.filter(s => s.subject !== ${JSON.stringify(ctx.subjects['Subject B'])});`,
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, ctx.courseId);
    const rows = await mapRows(page, ctx.courseId);
    expect(names(rows.subjects)).toEqual(['Subject A']);
    expect(names(rows.sections)).toEqual(['Standard A1', 'Standard A2']);
    expect(names(rows.tags)).toEqual(['Standard A1', 'Standard A2']);
  });

  test('Remove a competency and put it back — remove_section, restore_section', async ({ page }) => {
    const ctx = await seedMap(page, 'remove-restore');
    const sid = ctx.sections['Standard A2'];

    expect(
      await page.evaluate(({ cid, sid }) => window.removeCompetencies(cid, [sid]), { cid: ctx.courseId, sid }),
    ).toBe(1);
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, ctx.courseId);
    let rows = await mapRows(page, ctx.courseId);
    const gone = rows.sections.find(s => s.id === sid);
    expect(gone, 'the section is kept, not deleted').toBeTruthy();
    expect(gone.removed_at, 'and marked removed').not.toBeNull();
    expect(names(rows.tags), 'its competency is kept').toContain('Standard A2');

    // Put back in a later session, from the server's list of removed standards.
    const restored = await page.evaluate(
      async ({ cid, sid }) => {
        const res = await window.v2.listRemovedSections(cid);
        if (res.error) throw new Error('listRemovedSections: ' + res.error.message);
        window.mergeRemovedSectionsFromServer(cid, res.data);
        return window.restoreCompetency(cid, sid);
      },
      { cid: ctx.courseId, sid },
    );
    expect(restored, 'the server listed it, so it can be put back').toBe(true);
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, ctx.courseId);
    rows = await mapRows(page, ctx.courseId);
    expect(rows.sections.find(s => s.id === sid).removed_at, 'back in the class').toBeNull();
    expect(names(rows.tags)).toEqual(['Standard A1', 'Standard A2', 'Standard B1']);
  });

  test('Folders — added, edited, then read back exact', async ({ page }) => {
    const ctx = await seedMap(page, 'group-edit');
    const name = 'Ünïcode — “quoted” <b>folder</b> & more…';
    await changeMap(
      page,
      ctx.courseId,
      `const g = map.competencyGroups.find(g => g.name === 'Folder A');
       g.name = ${JSON.stringify(name)}; g.color = '#12ab34'; g.countsAsOne = false;
       map.competencyGroups.push({ id: 'grp_c', name: 'Folder C', color: '#445566', sortOrder: 2, displayOrder: 2, countsAsOne: true });`,
    );
    await waitForServerIds(page, ctx.courseId);
    await cycle(page, ctx.courseId);
    const rows = await mapRows(page, ctx.courseId);
    expect(
      rows.groups.map(g => ({ name: g.name, color: g.color, order: g.display_order, one: g.counts_as_one })),
    ).toEqual([
      { name, color: '#12ab34', order: 0, one: false },
      { name: 'Folder B', color: '#0033aa', order: 1, one: true },
      { name: 'Folder C', color: '#445566', order: 2, one: true },
    ]);
    expect(rows.groups[0].id, 'the edit changed the folder, it did not add a copy').toBe(ctx.groups['Folder A']);

    // Reordered: C first. display_order is what the map is ordered by.
    await changeMap(
      page,
      ctx.courseId,
      `const o = { 'Folder C': 0, 'Folder B': 1 };
       map.competencyGroups.forEach(g => { if (g.name in o) { g.displayOrder = o[g.name]; g.sortOrder = o[g.name]; } else { g.displayOrder = 2; g.sortOrder = 2; } });`,
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, ctx.courseId);
    expect((await mapRows(page, ctx.courseId)).groups.map(g => g.name)).toEqual(['Folder C', 'Folder B', name]);
  });

  test('Competency wording — saved, changed, forgotten', async ({ page }) => {
    await createTestCourse(page, makeCourseName('struct-desc'));
    const key = `${TEST_PREFIX} wording ${Date.now()}`;
    const read = () =>
      page.evaluate(async key => {
        const r = await window._supabase
          .from('competency_descriptor')
          .select('level, text')
          .eq('competency_key', key)
          .order('level');
        if (r.error) throw new Error('competency_descriptor read: ' + r.error.message);
        return r.data;
      }, key);
    const save = entries =>
      page.evaluate(async entries => {
        const res = await window.saveCompetencyDescriptors(entries);
        if (res && res.error) throw new Error('save_competency_descriptors: ' + res.error.message);
        await window.waitForPendingSyncs(15_000);
      }, entries);

    await save([
      { key, level: 1, text: 'Names one idea.' },
      { key, level: 3, text: 'Explains how the ideas connect.' },
    ]);
    await recycleSession(page);
    expect(await read()).toEqual([
      { level: 1, text: 'Names one idea.' },
      { level: 3, text: 'Explains how the ideas connect.' },
    ]);

    // Changed after sign-in: the load fills the bank, and only the real change is sent.
    await page.evaluate(() => window.loadCompetencyDescriptors());
    await save([
      { key, level: 1, text: 'Names one idea clearly.' },
      { key, level: 3, text: 'Explains how the ideas connect.' },
    ]);
    await recycleSession(page);
    expect(await read()).toEqual([
      { level: 1, text: 'Names one idea clearly.' },
      { level: 3, text: 'Explains how the ideas connect.' },
    ]);

    // An empty text forgets that level.
    await page.evaluate(() => window.loadCompetencyDescriptors());
    await save([{ key, level: 3, text: '' }]);
    await recycleSession(page);
    expect(await read(), 'level 3 is gone, level 1 stays').toEqual([{ level: 1, text: 'Names one idea clearly.' }]);
    await page.evaluate(() => window.loadCompetencyDescriptors());
    await save([{ key, level: 1, text: '' }]);
  });

  test('Custom tag removed in a later session — delete_custom_tag_by_label', async ({ page }) => {
    const courseId = await createTestCourse(page, makeCourseName('struct-ctag'));
    await openClass(page, courseId);
    await page.evaluate(cid => {
      window.addCustomTag(cid, 'Keep This Tag');
      window.addCustomTag(cid, 'Drop This Tag');
    }, courseId);
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await cycle(page, courseId);
    // The new session has no id for the tag it did not make.
    expect(await page.evaluate(cid => window.getCustomTags(cid), courseId)).toEqual(['Drop This Tag', 'Keep This Tag']);
    await page.evaluate(cid => window.removeCustomTag(cid, 'Drop This Tag'), courseId);
    await cycle(page, courseId);
    const labels = await page.evaluate(async cid => {
      const r = await window._supabase.from('custom_tag').select('label').eq('course_id', cid);
      if (r.error) throw new Error('custom_tag read: ' + r.error.message);
      return r.data.map(t => t.label);
    }, courseId);
    expect(labels).toEqual(['Keep This Tag']);
  });

  test('race-immediate-signOut — a delete, a folder edit and wording must drain', async ({ page }) => {
    const ctx = await seedMap(page, 'race');
    const key = `${TEST_PREFIX} race wording ${Date.now()}`;
    await page.evaluate(
      ({ cid, key, gone }) => {
        const map = window.getLearningMap(cid);
        map.sections = map.sections.filter(s => s.name !== 'Standard A2');
        map.competencyGroups.find(g => g.name === 'Folder B').name = 'Folder B renamed';
        map.subjects = map.subjects.filter(s => s.id !== gone);
        map.sections = map.sections.filter(s => s.subject !== gone);
        window.saveLearningMap(cid, map);
        window.saveCompetencyDescriptors([{ key, level: 2, text: 'Raced wording.' }]);
      },
      { cid: ctx.courseId, key, gone: ctx.subjects['Subject B'] },
    );
    await recycleSession(page);
    const rows = await mapRows(page, ctx.courseId);
    expect(names(rows.sections)).toEqual(['Standard A1']);
    expect(names(rows.subjects)).toEqual(['Subject A']);
    expect(names(rows.groups)).toEqual(['Folder A', 'Folder B renamed']);
    const wording = await page.evaluate(
      async key => (await window._supabase.from('competency_descriptor').select('text').eq('competency_key', key)).data,
      key,
    );
    expect(wording, 'the wording reached the database').toEqual([{ text: 'Raced wording.' }]);
    await openClass(page, ctx.courseId);
    await forgetLeftoverDescriptors(page);
  });
});
