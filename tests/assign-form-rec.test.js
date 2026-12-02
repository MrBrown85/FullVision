/**
 * The recording rows and the group rows of New Assessment's Student Work card (teacher/assign-form-rec.js, slice A7
 * of docs/plans/audio-submissions-plan.md): the defaults, the first row turning to Yes, the quiz hiding both, the
 * preview, and what saveAssessmentStudentWork keeps and sends with each flag off and on.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const REC = ['takes_recording', 'recording_minutes', 'recording_minutes_per', 'takes_link'];
const TOG = ['self_groups', 'self_group_max'];
// Off is the device's own switch ('0', as ?fv-build-off= sets it): both flags are on by default since Dec 1 2026.
const flag = (name, on) => localStorage.setItem('fv-build-' + name, on ? '1' : '0');
const BASE = {
  students_send: 'nothing',
  after_due: 'keep',
  accept_until: null,
  group_work: 'each',
  students_see_markup: true,
};
const form = (saved = BASE) =>
  AssignFormRec.seed(saved, Object.fromEntries(Object.keys(BASE).map(k => [k, saved[k] ?? BASE[k]])));
const rowsOf = (w, collab = 'individual') =>
  AssignFormRec.rows(['<first>', '<markup data-work-row="students_see_markup">'], 'c', w, collab);

beforeEach(() => {
  flag('recordings', true);
  flag('workTogether', true);
  window.QuizBuilder = undefined;
});
afterEach(() => {
  flag('recordings', false);
  flag('workTogether', false);
  window.QuizBuilder = undefined;
});

describe('the answers', () => {
  it('start at the defaults for a new piece', () => {
    expect(form()).toMatchObject({
      takes_recording: false,
      recording_minutes: null,
      recording_minutes_per: 'all',
      takes_link: false,
      self_groups: 'no',
      self_group_max: null,
      rec_target: 'none',
      group_cap: 'any',
    });
  });

  it('show what was saved', () => {
    const w = form({
      ...BASE,
      students_send: 'photos_files',
      takes_recording: true,
      recording_minutes: 6,
      recording_minutes_per: 'each',
      takes_link: true,
      self_groups: 'ok',
      self_group_max: 4,
    });
    expect(w).toMatchObject({
      takes_recording: true,
      rec_target: 'each',
      recording_minutes: 6,
      takes_link: true,
      self_groups: 'ok',
      group_cap: 'upto',
      self_group_max: 4,
    });
  });

  it('add nothing while both flags are off', () => {
    flag('recordings', false);
    flag('workTogether', false);
    expect(Object.keys(form({ ...BASE, takes_recording: true }))).toEqual(Object.keys(BASE));
    expect(rowsOf(form())).toHaveLength(2);
    expect(AssignFormRec.peekHtml(form())).toBe('');
    expect(AssignFormRec.peekOwns(form())).toBe(false);
  });

  it('only the flag that is on adds its keys', () => {
    flag('workTogether', false);
    const w = form();
    expect(REC.every(k => k in w)).toBe(true);
    expect(TOG.some(k => k in w)).toBe(false);
  });
});

describe('the first row', () => {
  it('turns to Yes, Photos or PDFs when a recording is taken and it was No (plan, call 2)', () => {
    const w = form();
    expect(AssignFormRec.set('takes_recording', 'yes', w)).toBe(true);
    expect(w.takes_recording).toBe(true);
    expect(w.students_send).toBe('photos_files');
  });

  it('stays at Yes, Photos when it was that', () => {
    const w = form({ ...BASE, students_send: 'photos' });
    AssignFormRec.set('takes_recording', 'yes', w);
    expect(w.students_send).toBe('photos');
  });

  it('No on the first row, or a quiz, takes the recording back', () => {
    const w = form({ ...BASE, students_send: 'photos', takes_recording: true });
    expect(AssignFormRec.set('students_send', 'nothing', w)).toBe(false);
    expect(w.takes_recording).toBe(false);
    const q = form({ ...BASE, students_send: 'photos', takes_recording: true });
    AssignFormRec.set('students_send', 'quiz', q);
    expect(q.takes_recording).toBe(false);
  });

  it('turning the recording on also turns the link on, until the teacher has chosen', () => {
    const w = form();
    AssignFormRec.set('takes_recording', 'yes', w);
    expect(w.takes_link).toBe(true);
    AssignFormRec.set('takes_link', 'no', w);
    AssignFormRec.set('takes_recording', 'no', w);
    AssignFormRec.set('takes_recording', 'yes', w);
    expect(w.takes_link).toBe(false);
  });
});

describe('the rows', () => {
  it('put the recording block under the first row and the group block before the markup row', () => {
    const rows = rowsOf(form());
    expect(rows).toHaveLength(4);
    expect(rows[1]).toContain('Can They Send a Recording?');
    expect(rows[2]).toContain('Can Students Make Their Own Groups?');
    expect(rows[3]).toContain('students_see_markup');
    expect(rows[1]).not.toContain('About How Long?');
    expect(rows[2]).not.toContain('How Many in a Group?');
  });

  it('show length and link with Yes, and Each Student only for a pair or a group', () => {
    const w = form();
    AssignFormRec.set('takes_recording', 'yes', w);
    const alone = rowsOf(w, 'individual')[1];
    expect(alone).toContain('About How Long?');
    expect(alone).toContain('Can They Paste a Link Instead?');
    expect(alone).toContain('In All');
    expect(alone).toContain('No Target');
    expect(alone).not.toContain('Each Student');
    expect(rowsOf(w, 'pair')[1]).toContain('Each Student');
    expect(rowsOf(w, 'group')[1]).toContain('Each Student');
  });

  it('give a length a starting number only when asked for one', () => {
    const w = form();
    AssignFormRec.set('takes_recording', 'yes', w);
    expect(w.recording_minutes).toBe(null);
    AssignFormRec.set('rec_target', 'each', w);
    expect(w).toMatchObject({ recording_minutes: 8, recording_minutes_per: 'each', rec_target: 'each' });
    AssignFormRec.set('rec_target', 'none', w);
    expect(w.recording_minutes).toBe(null);
  });

  it('show how many in a group with either Yes, and Up To starts at 3', () => {
    const w = form();
    AssignFormRec.set('self_groups', 'ok', w);
    expect(rowsOf(w)[2]).toContain('How Many in a Group?');
    AssignFormRec.set('group_cap', 'upto', w);
    expect(w.self_group_max).toBe(3);
    AssignFormRec.set('group_cap', 'any', w);
    expect(w.self_group_max).toBe(null);
  });

  it('show the group row for an individual piece', () => {
    expect(rowsOf(form(), 'individual')[2]).toContain('Can Students Make Their Own Groups?');
  });

  it('hide both blocks on a quiz', () => {
    window.QuizBuilder = { chosen: () => 'quiz' };
    expect(rowsOf(form())).toHaveLength(2);
    expect(AssignFormRec.peekHtml({ ...form(), takes_recording: true, self_groups: 'yes' })).toBe('');
  });
});

describe('the preview', () => {
  it('shows what the student will see', () => {
    const w = form({
      ...BASE,
      students_send: 'photos_files',
      takes_recording: true,
      takes_link: true,
      self_groups: 'yes',
    });
    expect(AssignFormRec.peekOwns(w)).toBe(true);
    const html = AssignFormRec.peekHtml(w);
    [
      'Record Here',
      'Choose a File',
      'Use the Camera',
      'Paste a Link',
      'Work Together',
      'Start or Join a Group',
    ].forEach(t => expect(html).toContain(t));
    w.takes_link = false;
    w.self_groups = 'no';
    const small = AssignFormRec.peekHtml(w);
    expect(small).not.toContain('Paste a Link');
    expect(small).not.toContain('Work Together');
  });
});

describe('saving', () => {
  it('writes the plan’s keys, and a quiz writes neither', () => {
    const w = form({ ...BASE, students_send: 'photos_files' });
    AssignFormRec.set('takes_recording', 'yes', w);
    AssignFormRec.set('rec_target', 'each', w);
    AssignFormRec.set('self_groups', 'ok', w);
    AssignFormRec.set('group_cap', 'upto', w);
    const out = AssignFormRec.forSave(w);
    expect(out).toMatchObject({
      takes_recording: true,
      recording_minutes: 8,
      recording_minutes_per: 'each',
      takes_link: true,
      self_groups: 'ok',
      self_group_max: 3,
    });
    expect(out).not.toHaveProperty('rec_target');
    expect(out).not.toHaveProperty('group_cap');
    window.QuizBuilder = { chosen: () => 'quiz' };
    expect(AssignFormRec.forSave(w)).toMatchObject({
      takes_recording: false,
      takes_link: false,
      self_groups: 'no',
      self_group_max: null,
    });
  });

  it('leaves the answers alone when the card has none of the new keys', () => {
    expect(AssignFormRec.forSave(BASE)).toBe(BASE);
  });

  it('keeps a piece’s saved keys in Demo Mode when the form did not ask for them', () => {
    const now = { takes_recording: true, self_groups: 'yes' };
    expect(AssignFormRec.rowKeys(BASE, now, true)).toEqual(now);
    expect(AssignFormRec.rowKeys(BASE, {}, true)).toEqual({});
  });
});
