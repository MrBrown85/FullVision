/**
 * What is in the one file Download Class Backup saves (data-api/backup.ts): scores with + and −, points out of a
 * student's own total, statuses, ticks, comments, levels set by hand, notes, goals, reflections, observations, report
 * comments and ratings, the settings, and a class with nothing in it yet. A part left out would be missed only on the day
 * a class is restored. Each file is the one the old computer app saved for the same class, recorded before it was deleted
 * (Dec 29, 2026): fixtures/old-answers/class-backup.json.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { forgetKept, openKept } from './helpers/kept-assessment-class.js';
import { classBackup } from '../data-api/backup.ts';

const kept = JSON.parse(readFileSync(new URL('./fixtures/old-answers/class-backup.json', import.meta.url), 'utf8'));

let wasDemo;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(kept.now), toFake: ['Date'] });
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

it.each(Object.entries(kept.classes))('holds all of %s', async (_name, { course, held, onDevice, name, file }) => {
  openKept(course, held);
  for (const [key, value] of Object.entries(onDevice)) localStorage.setItem(key, JSON.stringify(value));
  const saved = await classBackup(course.id);
  forgetKept(course.id);
  expect(JSON.parse(saved.text)).toEqual(file);
  expect(saved.name).toBe(name); // the class's own day, though it is past midnight in UTC
});
