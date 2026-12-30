/**
 * When students can open a reflection (docs/STUDENT-VOICE-PLAN.md, PR 5;
 * docs/plans/reflect-plan.md): shared/questionnaires.ts, and the closing date
 * the class's Reflect settings save (data-api/reflections.ts).
 *
 * In Demo Mode a reflection turns on from its template and saves on this
 * device; the switch is the gate (no closing date set by itself; one past
 * its closing date shows Off and turning it On clears the date).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readReflections, setCloses } from '../data-api/reflections.ts';
import { closingProblem } from '../features/class-settings/model/reflect.ts';

const CID = 'course-sq';

describe('Questionnaires module', () => {
  var originals;

  beforeEach(() => {
    localStorage.clear();
    originals = { isDemoMode: globalThis.isDemoMode };
    globalThis.isDemoMode = () => true;
    Questionnaires._reset();
  });

  afterEach(() => {
    globalThis.isDemoMode = originals.isDemoMode;
  });

  it('finds the grade, the reporting period and the templates', () => {
    expect(Questionnaires.courseGrade({ gradeLevel: '8' })).toBe(8);
    expect(Questionnaires.courseGrade({ gradeLevel: '10-12' })).toBeNull();
    expect(Questionnaires.courseGrade({ gradeLevel: '6' })).toBeNull();
    expect(Questionnaires.periodFor(new Date(2026, 9, 24))).toBe(1);
    expect(Questionnaires.periodFor(new Date(2027, 1, 10))).toBe(2);
    expect(Questionnaires.periodFor(new Date(2027, 4, 10))).toBe(3);
    expect(Questionnaires.reflectionTemplate(8, 1).title).toBe('November Reflection');
    expect(Questionnaires.template('about-me').questions.length).toBe(8);
  });

  it('turns on from a template, keeps it on this device, and turns off', async () => {
    await Questionnaires.load(CID);
    var q = await Questionnaires.turnOn(CID, { kind: 'about_me', template_id: 'about-me' });
    expect(q.id).toMatch(/^q/);
    expect(q.is_on).toBe(true);
    expect(q.questions).toHaveLength(8);
    expect(q.questions[7].teacher_only).toBe(true);
    Questionnaires._reset();
    await Questionnaires.load(CID);
    expect(Questionnaires.list(CID)).toHaveLength(1);
    await Questionnaires.setOn(CID, q.id, false);
    expect(Questionnaires.list(CID)[0].is_on).toBe(false);
  });

  it('says whether a reflection is off, opens later, is in the Reflect tab or has closed', () => {
    var q = { is_on: true, opens_on: '2026-11-03', closes_on: '2026-11-14' };
    expect(Questionnaires.status(q, '2026-10-24')).toEqual({ state: 'upcoming', text: 'Opens Nov 3' });
    expect(Questionnaires.status(q, '2026-11-05')).toEqual({
      state: 'open',
      text: 'In Students’ Reflect Tab',
      until: 'Until Nov 14',
    });
    expect(Questionnaires.status(q, '2026-11-14').state).toBe('open');
    expect(Questionnaires.status(q, '2026-11-20')).toEqual({ state: 'closed', text: 'Closed Nov 14' });
    expect(Questionnaires.status(Object.assign({}, q, { is_on: false })).state).toBe('off');
    expect(Questionnaires.status({ is_on: true, opens_on: '2026-11-03', closes_on: null }, '2026-11-05').until).toBe(
      'Until you turn it off',
    );
    expect(Questionnaires.visible(q, '2026-11-05')).toBe(true);
    expect(Questionnaires.visible(q, '2026-11-20')).toBe(false);
  });

  it('the switch is the gate: On opens today with no closing date', async () => {
    await Questionnaires.load(CID);
    var q = await Questionnaires.turnOn(CID, { kind: 'about_me', template_id: 'about-me' }, '2026-11-16');
    expect(q).toMatchObject({ is_on: true, opens_on: '2026-11-16', closes_on: null });
    expect(Questionnaires.status(q, '2026-12-25').state).toBe('open');
    await Questionnaires.setOn(CID, q.id, false);
    expect(
      Questionnaires.status(
        Questionnaires.find(CID, x => x.id === q.id),
        '2026-11-16',
      ).state,
    ).toBe('off');
  });

  it('turning On one past its closing date clears the date; a later date is kept', async () => {
    await Questionnaires.load(CID);
    var q = await Questionnaires.save(CID, {
      kind: 'about_me',
      template_id: 'about-me',
      title: 'About Me',
      opens_on: '2026-10-01',
      closes_on: '2026-11-01',
      is_on: true,
      questions: null,
    });
    expect(Questionnaires.status(q, '2026-11-16')).toEqual({ state: 'closed', text: 'Closed Nov 1' });
    var back = await Questionnaires.turnOn(CID, { id: q.id }, '2026-11-16');
    expect(back).toMatchObject({ id: q.id, is_on: true, opens_on: '2026-10-01', closes_on: null });
    expect(back.questions).toHaveLength(8);
    // Off with a closing date still ahead: On keeps it.
    await Questionnaires.save(CID, Object.assign({}, back, { is_on: false, closes_on: '2026-12-01' }));
    var again = await Questionnaires.turnOn(CID, { id: q.id }, '2026-11-16');
    expect(again).toMatchObject({ is_on: true, closes_on: '2026-12-01' });
  });
});

describe('the closing date in Class Settings', () => {
  let wasDemo;

  beforeEach(async () => {
    localStorage.clear();
    wasDemo = globalThis.isDemoMode;
    globalThis.isDemoMode = () => true;
    Questionnaires._reset();
    saveCourses({ [CID]: { id: CID, name: 'Science 8', gradeLevel: '8', gradingSystem: 'proficiency' } });
    await Questionnaires.load(CID);
  });

  afterEach(() => {
    globalThis.isDemoMode = wasDemo;
    saveCourses({});
  });

  const shown = id => readReflections(CID).find(each => each.id === id);
  const kept = id => Questionnaires.find(CID, x => x.id === id).closes_on;

  it('one optional closing date: set, refused when past, cleared', async () => {
    const { id } = await Questionnaires.turnOn(CID, { kind: 'about_me', template_id: 'about-me' });
    expect(closingProblem('2020-01-01', '2026-11-16')).toBe('That day has passed. Pick today or a later day.');
    expect(closingProblem('2999-11-30', '2026-11-16')).toBe('');
    expect(closingProblem('', '2026-11-16')).toBe('');
    expect(await setCloses(CID, id, '2999-11-30')).toBe(true);
    expect(kept(id)).toBe('2999-11-30');
    expect(shown(id)).toMatchObject({ closes: '2999-11-30', untilWords: expect.stringContaining('Until Nov 30') });
    expect(await setCloses(CID, id, '')).toBe(true);
    expect(kept(id)).toBeNull();
    expect(shown(id)).toMatchObject({ closes: '', untilWords: 'Until you turn it off' });
  });
});
