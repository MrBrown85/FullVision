/**
 * Demo Mode stays on this computer. The page still has the anon Supabase
 * client, so writes used to go out and fail ("permission denied", 401):
 * saved categories never reached the cache, "1 unsynced change" stuck, and
 * creating a class with a curriculum reported that its competencies failed
 * to sync. Now no RPC leaves the page in Demo Mode, and those saves apply
 * locally.
 */
import './setup.js';
import './helpers/page-names.js';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

/* The student page's card path (s/app.ts, s/assignments.ts,
   s/student-data.ts; docs/plans/student-page-build-plan.md, 1.10). Demo Mode
   builds the card, the identity check and the page for one class on the
   device, and the edge function is never asked.
   Since S0-W1 a real card does ask it, from one place: `ask` in s/app.ts,
   which answers on the device and returns before the call whenever the
   page is in Demo Mode. The other two files still hold no way to ask. */
describe('Demo Mode sends nothing from the student page', () => {
  const CARD_FILES = ['s/app.ts', 's/assignments.ts', 's/student-data.ts', 's/settings.ts', 's/icon-count.ts'];
  const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf-8');

  it.each(CARD_FILES)('%s has no way of its own to reach a server', file => {
    const src = source(file);
    expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
    expect(src).not.toMatch(/functions\/v1|supabase\.co|__ENV/i);
    if (file !== 's/app.ts') expect(src).not.toMatch(/StudentPage\.call\b|supabase/i);
  });

  it('s/app.ts asks the function from one place, and never from Demo Mode', () => {
    const src = source('s/app.ts');
    // One call, and no other name for it.
    expect(src.match(/StudentPage\.call\b/g)).toHaveLength(1);
    expect(src).not.toMatch(/=\s*StudentPage\.call\b|StudentPage\[/);
    // It is the last line of `fromFunction` (all `ask` calls), after Demo Mode has returned its own answer.
    expect(src.match(/\bfromFunction\(/g)).toHaveLength(2);
    const ask = /\n {2}function fromFunction\(route[^)]*\)(?:: [^{]+)? \{\n([\s\S]*?)\n {2}\}\n/.exec(src)[1];
    expect(ask.replace(/\s+/g, ' ').trim()).toBe(
      'if (pageState.S.demo) { const answer = pageState.demo ? DEMO_ANSWERS[route] : null; ' +
        "return Promise.resolve(answer ? answer(body || {}) : { ok: false, error: 'not_found' }); } " +
        'return StudentPage.call(Object.assign({ route: route }, body));',
    );
  });

  it.each(['#demo-card', '#demo-card-password', '#demo-card-letter', '#demo-card-both'])(
    '%s walks card, Is This You? and Assignments with no request',
    async hash => {
      const page = openStudentPage();
      await page.start(hash);
      expect(page.root().querySelector('form[data-form="card"]')).toBeTruthy();
      await page.submit('form[data-form="card"]');
      expect(page.root().querySelector('.sp-big').textContent).toBe('Is this you, Cece?');
      // No, That's Not Me, and back to the card.
      await page.click('[data-act="card-notme"]');
      await page.click('[data-act="card-restart"]');
      await page.submit('form[data-form="card"]');
      // The code box under Is This You? opens the sample card again, on the device.
      page.type('#sp-code', 'K7M-4QX');
      await page.submit('form.sp-code-box');
      expect(page.root().querySelector('.sp-big').textContent).toBe('Is this you, Cece?');
      // A wrong try, then the right one.
      page.type('#sp-ident', '0');
      await page.click('[data-act="card-yes"]');
      expect(page.root().querySelector('.sp-msg').textContent).toContain('4 tries left.');
      page.type('#sp-ident', hash === '#demo-card-password' ? page.T.DEMO.password : page.T.DEMO.number);
      await page.click('[data-act="card-yes"]');
      // The sample class has bulletins, so the page opens on them (B1g); Assignments is the next tab.
      expect(page.root().querySelector('.sp-page-title').textContent).toBe('Bulletins');
      await page.click('.sp-tabs-bottom [data-tab="assignments"]');
      expect(page.root().querySelector('.sp-page-title').textContent).toBe('Assignments');
      expect(page.root().querySelectorAll('.sp-row, .sp-piece').length).toBeGreaterThan(0);
      expect(page.calls).toEqual([]);
      // The only files fetched late are the site's own student-grades.ts and constants.ts.
      expect(page.fetched).toEqual(['../shared/constants.ts', '../shared/student-grades.ts']);
    },
  );

  it('the other demo addresses still call nothing', async () => {
    for (const hash of ['#demo', '#demo-about']) {
      const page = openStudentPage();
      await page.start(hash);
      expect(page.calls, hash).toEqual([]);
      // Demo Mode's questions come from the site's own templates file.
      expect(page.fetched, hash).toEqual(['../shared/questionnaire-templates.ts']);
    }
  });
});
