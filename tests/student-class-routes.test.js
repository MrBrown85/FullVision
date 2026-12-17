/**
 * The student page's class routes (s/app.ts CLASS_ROUTES): askClass refuses any route not on the list as
 * signed_out, before anything is sent. Write Your Work's three routes were missing from it from W4 until
 * Dec 1 2026, so on a real card the editor never opened its draft, never saved, and Send My Writing was
 * refused, while Demo Mode (which never asks) worked. This holds the list to what the page's files ask for
 * and to what the edge function serves.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WRITING_ROUTES } from '../supabase/functions/student-submit/writing-routes.ts';
import { SEND_ROUTES } from '../supabase/functions/student-submit/send-routes.ts';
import { ORIGINAL_ROUTES } from '../supabase/functions/student-submit/original-routes.ts';
import { RECORDING_ROUTES } from '../supabase/functions/student-submit/recording-routes.ts';
import { KEPT_ROUTES } from '../supabase/functions/student-submit/kept-routes.ts';
import { TAKE_ROUTES } from '../supabase/functions/student-submit/take-routes.ts';
import { studentPageScripts } from './helpers/student-page-context.js';

const dir = new URL('../s/', import.meta.url);
const app = readFileSync(new URL('app.ts', dir), 'utf-8');
const start = app.indexOf('var CLASS_ROUTES = ');
const block = app.slice(start, app.indexOf('});', start));
// The recordings' routes are listed beside the module that asks them (s/rec-data-live.ts, RecDataLive.ROUTES), and
// CLASS_ROUTES takes them in (2026120101).
const live = readFileSync(new URL('rec-data-live.ts', dir), 'utf-8');
const liveBlock = live.slice(live.indexOf('ROUTES: {'), live.indexOf('},', live.indexOf('ROUTES: {')));
// And a take's, beside s/take-sync-live.ts (TakeSyncLive.ROUTES, 2026120108).
const takeLive = readFileSync(new URL('take-sync-live.ts', dir), 'utf-8');
const takeBlock = takeLive.slice(
  takeLive.indexOf('TL_ROUTES = {'),
  takeLive.indexOf('}', takeLive.indexOf('TL_ROUTES = {')),
);
const listed = new Set(
  [
    ...block.matchAll(/^\s*'?([a-z-]+)'?: 1,/gm),
    ...liveBlock.matchAll(/^\s*'?([a-z-]+)'?: 1,/gm),
    ...takeBlock.matchAll(/'([a-z-]+)': 1/g),
  ].map(m => m[1]),
);

/* Every route a file of the student page asks for by name, through askClass or a screen's own askRoute. */
const asked = new Set();
for (const f of readdirSync(dir).filter(n => /\.(js|ts)$/.test(n) && !n.endsWith('.d.ts'))) {
  const src = readFileSync(new URL(f, dir), 'utf-8');
  for (const m of src.matchAll(/ask(?:Class|Route)\(\s*'([a-z-]+)'/g)) asked.add(m[1]);
  // RecDataLive asks through its own ask(route, body), which is askClass.
  if (f === 'rec-data-live.js') for (const m of src.matchAll(/ask\(\s*'([a-z-]+)'/g)) asked.add(m[1]);
}
// send-writing.js names the route send.js asks with: writing-send for a send with writing.
asked.add('writing-send');

describe("the student page's class routes", () => {
  it('lists every route a screen asks for by name', () => {
    expect([...asked].filter(r => !listed.has(r))).toEqual([]);
  });

  it("lists every route of Write Your Work's (writing-routes.ts) and every send route a phone asks", () => {
    expect(Object.keys(WRITING_ROUTES).filter(r => !listed.has(r))).toEqual([]);
    const phone = Object.keys(SEND_ROUTES).filter(r => r !== 'sweep' && r !== 'scheduled-sweep');
    expect(phone.filter(r => !listed.has(r))).toEqual([]);
  });

  it("lists a student's two original routes, and none of a teacher's (those carry a sign-in token, not a card)", () => {
    const routes = Object.keys(ORIGINAL_ROUTES);
    expect(routes.filter(r => !r.startsWith('teacher-') && !listed.has(r))).toEqual([]);
    expect(routes.filter(r => r.startsWith('teacher-') && listed.has(r))).toEqual([]);
  });

  it('takes in every recording route (recording-routes.ts), through RecDataLive.ROUTES', () => {
    expect(app).toContain('var CLASS_ROUTES = Object.assign({}, (window as any).RecDataLive?.ROUTES, {');
    expect(Object.keys(RECORDING_ROUTES).filter(r => !listed.has(r))).toEqual([]);
    expect(listed.has('rec-list') && listed.has('original-start')).toBe(true);
  });

  it("takes in Send Just the File's two routes (kept-routes.ts), through SendKept.ROUTES, loaded before app.js", () => {
    const kept = readFileSync(new URL('send-kept.ts', dir), 'utf-8');
    const routes = kept.slice(kept.indexOf('ROUTES: {'), kept.indexOf('}', kept.indexOf('ROUTES: {')));
    const named = new Set([...routes.matchAll(/'([a-z-]+)': 1/g)].map(m => m[1]));
    expect([...named].sort()).toEqual(Object.keys(KEPT_ROUTES).sort());
    for (const m of kept.matchAll(/ask\(\s*'([a-z-]+)'/g)) expect(named.has(m[1])).toBe(true);
    expect(app).toContain('(window.SendKept || {}).ROUTES');
    // The page's run order: its entry's imports (s/entry.js).
    const order = studentPageScripts();
    expect(order.indexOf('s/send-kept.ts')).toBeGreaterThan(-1);
    expect(order.indexOf('s/send-kept.ts')).toBeLessThan(order.indexOf('s/app.ts'));
  });

  it('takes in the five rec-take routes (take-routes.ts), added to RecDataLive.ROUTES, loaded before app.js', () => {
    const take = readFileSync(new URL('take-sync-live.ts', dir), 'utf-8');
    const routes = take.slice(take.indexOf('TL_ROUTES = {'), take.indexOf('}', take.indexOf('TL_ROUTES = {')));
    const named = new Set([...routes.matchAll(/'([a-z-]+)': 1/g)].map(m => m[1]));
    expect([...named].sort()).toEqual(Object.keys(TAKE_ROUTES).sort());
    for (const m of take.matchAll(/ask(?:Class)?\(\s*'([a-z-]+)'/g)) expect(named.has(m[1])).toBe(true);
    // Added to RecDataLive.ROUTES, which CLASS_ROUTES takes in; rec-data-live.js loads before this file.
    expect(take).toContain('Object.assign(recLive.ROUTES, TL_ROUTES)');
    expect(app).toContain('(window as any).RecDataLive?.ROUTES');
    const order = studentPageScripts();
    expect(order.indexOf('s/take-sync.ts')).toBeGreaterThan(-1);
    expect(order.indexOf('s/take-sync-live.ts')).toBeGreaterThan(order.indexOf('s/take-sync.ts'));
    expect(order.indexOf('s/take-sync-live.ts')).toBeGreaterThan(order.indexOf('s/rec-data-live.ts'));
    expect(order.indexOf('s/take-sync-live.ts')).toBeLessThan(order.indexOf('s/app.ts'));
  });
});
