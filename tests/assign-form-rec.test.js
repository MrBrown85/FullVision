/**
 * The Student Work card's answers on New / Edit Assessment (teacher/assign-form-rec.js, slice A7 of
 * docs/plans/audio-submissions-plan.md, redrawn in docs/plans/student-work-card-plan.md): the defaults, No taking a
 * recording back, the ticks and Maximum Length (teacher/assign-form-card.js), the group switches
 * (teacher/assign-form-groups.js), "<First> Sees" (teacher/assign-form-peek.js), and what saveAssessmentStudentWork
 * keeps and sends with each flag off and on.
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
const list = (w, o = {}) => AssignFormCard.listHtml(w, { due: '', collab: 'individual', markup: true, ...o });
const questions = html => [...html.matchAll(/class="af-sw-q"[^>]*>([^<]*)</g)].map(m => m[1]);
const ticked = html =>
  [...html.matchAll(/aria-checked="true"[^>]*data-field="kind" data-value="(\w+)"/g)].map(m => m[1]);
const press = (w, field, value) => AssignFormCard.press(field, value, w);
let wasDemo;

beforeEach(() => {
  flag('recordings', true);
  flag('workTogether', true);
  window.QuizBuilder = undefined;
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
});
afterEach(() => {
  flag('recordings', false);
  flag('workTogether', false);
  window.QuizBuilder = undefined;
  window.isDemoMode = wasDemo;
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

  it('add only Photos and Text Editor while both flags are off', () => {
    flag('recordings', false);
    flag('workTogether', false);
    const w = form({ ...BASE, takes_recording: true });
    expect(Object.keys(w)).toEqual([...Object.keys(BASE), 'takes_photos', 'takes_writing']);
    expect(list({ ...w, students_send: 'photos' })).not.toContain('Recording');
    expect(AssignFormGroups.html({ ...w, students_send: 'photos' })).toBe('');
  });

  it('only the flag that is on adds its keys', () => {
    flag('workTogether', false);
    const w = form();
    expect(REC.every(k => k in w)).toBe(true);
    expect(TOG.some(k => k in w)).toBe(false);
  });
});

describe('the first row', () => {
  it('is the only row at rest, No first', () => {
    const html = list(form());
    expect(questions(html)).toEqual(['Do Students Send You Their Work?']);
    expect(html.indexOf('>No<')).toBeLessThan(html.indexOf('>Yes<'));
  });

  it('Yes starts at Photos, Files and Text Editor, and No then Yes gives back what it held', () => {
    const w = form();
    expect(press(w, 'students_send', 'yes')).toBe(true);
    expect(w.students_send).toBe('photos_files');
    expect(ticked(list(w))).toEqual(['photos', 'files', 'writing']);
    press(w, 'kind', 'files');
    expect(w.students_send).toBe('photos');
    expect(press(w, 'students_send', 'nothing')).toBe(false);
    w.students_send = 'nothing';
    press(w, 'students_send', 'yes');
    expect(w.students_send).toBe('photos');
  });

  it('No keeps every tick, so Yes brings a recording-only piece back as it was', () => {
    const w = form({
      ...BASE,
      students_send: 'photos',
      takes_photos: false,
      takes_writing: false,
      takes_recording: true,
    });
    expect(press(w, 'students_send', 'nothing')).toBe(false);
    w.students_send = 'nothing'; // what the page does next
    expect(w.takes_recording).toBe(true);
    press(w, 'students_send', 'yes');
    expect(ticked(list(w))).toEqual(['recording']);
    expect(AssignFormRec.forSave(w)).toMatchObject({ students_send: 'photos', takes_recording: true });
  });

  it('a new quiz saves neither a recording nor groups; an existing piece keeps what it holds', () => {
    window.QuizBuilder = { chosen: () => 'quiz', picked: () => true };
    const fresh = { ...form({ ...BASE, takes_recording: true, self_groups: 'yes' }), _collabWas: null };
    expect(AssignFormRec.forSave(fresh)).toMatchObject({ takes_recording: false, self_groups: 'no' });
    const kept = { ...form({ ...BASE, takes_recording: true, self_groups: 'yes' }), _collabWas: 'individual' };
    expect(AssignFormRec.forSave(kept)).toMatchObject({ takes_recording: true, self_groups: 'yes' });
  });
});

describe('the rows on Yes', () => {
  it('ask what they can send, late work with a due date, and feedback, in that order', () => {
    const w = form({ ...BASE, students_send: 'photos_files' });
    expect(questions(list(w, { due: '2026-11-20' }))).toEqual([
      'Do Students Send You Their Work?',
      'What Can They Send?',
      'Can Students Send It Late?',
      'Assignment Close Date (optional)',
      'Can Students Read Your Feedback?',
    ]);
    expect(questions(list(w))).not.toContain('Can Students Send It Late?');
    expect(questions(list(w, { markup: false }))).not.toContain('Can Students Read Your Feedback?');
  });

  it('keep the last tick on', () => {
    const w = form({ ...BASE, students_send: 'photos_files' });
    press(w, 'kind', 'photos');
    press(w, 'kind', 'writing');
    expect(list(w)).toMatch(
      /aria-checked="true" aria-disabled="true" data-action="setFormWork" data-field="kind" data-value="files"/,
    );
    press(w, 'kind', 'files');
    expect(AssignFormCard.kinds(w)).toMatchObject({ photos: false, files: true, writing: false });
  });

  it('take a Link with no Recording where the kinds can be kept, and only with one where they cannot', () => {
    const w = form({ ...BASE, students_send: 'photos_files' });
    press(w, 'kind', 'link');
    expect(AssignFormCard.kinds(w).link).toBe(true);
    window.isDemoMode = () => false;
    const old = form({ ...BASE, students_send: 'photos_files' });
    press(old, 'kind', 'link');
    press(old, 'kind', 'photos');
    expect(AssignFormCard.kinds(old)).toMatchObject({ link: false, photos: true });
    press(old, 'kind', 'recording');
    press(old, 'kind', 'link');
    expect(AssignFormCard.kinds(old)).toMatchObject({ recording: true, link: true });
    press(old, 'kind', 'recording');
    expect(AssignFormCard.kinds(old)).toMatchObject({ recording: false, link: false });
  });

  it('give Maximum Length No Limit until asked, 8 to start, and In All / Each Student only for a pair or group', () => {
    const w = form({ ...BASE, students_send: 'photos_files' });
    press(w, 'kind', 'recording');
    expect(list(w)).toContain('value="No Limit"');
    expect(list(w, { collab: 'pair' })).not.toContain('Each Student');
    press(w, 'rec_len', 'up');
    expect(w).toMatchObject({ recording_minutes: 8, recording_minutes_per: 'all', rec_target: 'all' });
    expect(list(w)).not.toContain('Each Student');
    expect(list(w, { collab: 'group' })).toMatch(/aria-checked="true"[^>]*data-field="rec_per" data-value="all"/);
    press(w, 'rec_per', 'each');
    expect(w.rec_target).toBe('each');
    // Drawing changes nothing: an Individual piece stored with Each Student keeps it until the control is pressed.
    list(w, { collab: 'individual' });
    expect(w.recording_minutes_per).toBe('each');
    expect(AssignFormRec.forSave(w).recording_minutes_per).toBe('each');
    press(w, 'rec_typed', '1');
    press(w, 'rec_len', 'down');
    expect(w).toMatchObject({ recording_minutes: null, rec_target: 'none' });
  });

  it('read late work as No (stop) or Yes (keep, or until with the day in the box), and keep a value they do not offer', () => {
    const w = form({ ...BASE, students_send: 'photos', after_due: 'until', accept_until: '2026-12-04' });
    expect(list(w, { due: '2026-11-20' })).toContain('value="2026-12-04"');
    expect(AssignFormCard.closeDate(w, '')).toBe(true);
    expect(w).toMatchObject({ after_due: 'keep', accept_until: null });
    press(w, 'late', 'no');
    expect(w.after_due).toBe('stop');
    press(w, 'late', 'yes');
    expect(w.after_due).toBe('keep');
    const term = form({ ...BASE, students_send: 'photos', after_due: 'term' });
    expect(list(term, { due: '2026-11-20' })).toMatch(/aria-checked="true"[^>]*data-field="late" data-value="yes"/);
    press(term, 'late', 'no');
    press(term, 'late', 'yes');
    expect(term.after_due).toBe('term');
  });

  it('refuse a close date before the due date: the answer keeps what it held and the box says why', () => {
    const w = form({ ...BASE, students_send: 'photos', after_due: 'until', accept_until: '2026-12-04' });
    expect(AssignFormCard.closeDate(w, '2026-11-10', '2026-11-20')).toBe(true);
    expect(w).toMatchObject({ after_due: 'until', accept_until: '2026-12-04' });
    let html = list(w, { due: '2026-11-20' });
    expect(html).toContain('value="2026-11-10" aria-invalid="true"');
    expect(html).toContain('Choose the due date or a later day.');
    AssignFormCard.closeDate(w, '2026-11-27', '2026-11-20');
    expect(w).toMatchObject({ after_due: 'until', accept_until: '2026-11-27' });
    expect(list(w, { due: '2026-11-20' })).not.toContain('aria-invalid');
    // The due date moved past it: said on the form, before Save.
    html = list(w, { due: '2026-12-01' });
    expect(html).toContain('value="2026-11-27" aria-invalid="true"');
    // No takes the box away, and its complaint.
    press(w, 'late', 'no');
    expect(list(w, { due: '2026-12-01' })).not.toContain('aria-invalid');
  });

  it('show Until End of Term as Yes with the term’s last day; left alone it stays term, a new day is Until, empty is Keep', () => {
    const was = window.termLastDay;
    window.termLastDay = (cid, due) => (cid === 'c1' && due === '2026-11-20' ? '2027-01-29' : '');
    try {
      const w = form({ ...BASE, students_send: 'photos', after_due: 'term' });
      const html = list(w, { due: '2026-11-20', cid: 'c1' });
      expect(html).toMatch(/aria-checked="true"[^>]*data-field="late" data-value="yes"/);
      expect(html).toContain(
        'id="af-accept-until" data-action-change="setFormWorkUntil" min="2026-11-20" value="2027-01-29"',
      );
      expect(AssignFormRec.forSave(w).after_due).toBe('term');
      AssignFormCard.closeDate(w, '2027-01-15', '2026-11-20');
      expect(w).toMatchObject({ after_due: 'until', accept_until: '2027-01-15' });
      const cleared = form({ ...BASE, students_send: 'photos', after_due: 'term' });
      AssignFormCard.closeDate(cleared, '', '2026-11-20');
      expect(cleared).toMatchObject({ after_due: 'keep', accept_until: null });
      const closed = form({ ...BASE, students_send: 'photos', after_due: 'term' });
      press(closed, 'late', 'no');
      expect(closed.after_due).toBe('stop');
    } finally {
      window.termLastDay = was;
    }
  });

  it('take a refused close date as typed once the due date is moved earlier', () => {
    const w = form({ ...BASE, students_send: 'photos' });
    AssignFormCard.closeDate(w, '2026-11-18', '2026-11-20');
    expect(list(w, { due: '2026-11-20' })).toContain('aria-invalid="true"');
    expect(w.after_due).toBe('keep');
    const html = list(w, { due: '2026-11-15' });
    expect(html).not.toContain('aria-invalid');
    expect(html).toContain('value="2026-11-18"');
    expect(w).toMatchObject({ after_due: 'until', accept_until: '2026-11-18', _untilBad: '' });
  });

  it('have no blue blocks, no New tags and no Who Sends', () => {
    const html = list(form({ ...BASE, students_send: 'photos', takes_recording: true }), { collab: 'group' });
    expect(html).not.toContain('af-rec-block');
    expect(html).not.toContain('>New<');
    expect(html).not.toContain('Who Sends');
  });
});

describe('the group switches', () => {
  it('show only while the piece takes work, and not on a quiz', () => {
    expect(AssignFormGroups.html(form())).toBe('');
    const w = form({ ...BASE, students_send: 'photos' });
    expect(AssignFormGroups.html(w)).toContain('Students Make Their Own Groups');
    window.QuizBuilder = { chosen: () => 'quiz', picked: () => true };
    expect(AssignFormGroups.html(w)).toBe('');
  });

  it('turn on with permission, then Any Number, then Up To 3', () => {
    window.AssignCollab = { collaboration: 'group' };
    try {
      const w = form({ ...BASE, students_send: 'photos' });
      AssignFormGroups.press('own_on', 'yes', w);
      expect(w.self_groups).toBe('ok');
      let html = AssignFormGroups.html(w);
      expect(html).toContain('With My Permission');
      expect(html).toContain('value="Any Number"');
      AssignFormGroups.press('own_step', 'up', w);
      expect(w).toMatchObject({ self_group_max: 3, group_cap: 'upto' });
      AssignFormGroups.press('own_perm', 'no', w);
      expect(w.self_groups).toBe('yes');
      window.AssignCollab = { collaboration: 'pair' };
      html = AssignFormGroups.html(w);
      expect(html).toContain('Students Make Their Own Pairs');
      expect(html).not.toContain('How Many in a Group?');
      // Made a pair on this form: no size. A pair stored with a size (the old form offered one) keeps it.
      AssignFormGroups.forSave(w);
      expect(w.self_group_max).toBe(null);
      const pair = {
        ...form({ ...BASE, students_send: 'photos', self_groups: 'yes', self_group_max: 4 }),
        _collabWas: 'pair',
      };
      AssignFormGroups.forSave(pair);
      expect(pair.self_group_max).toBe(4);
    } finally {
      delete window.AssignCollab;
    }
  });
});

describe('the preview', () => {
  it('shows a button for each tick, the first filled, and Work Together', () => {
    const w = form({ ...BASE, students_send: 'photos_files', takes_recording: true, takes_link: true });
    const html = AssignFormPeek.sendHtml(w);
    const words = [...html.matchAll(/<\/svg>([^<]+)<\/span>/g)].map(m => m[1]);
    expect(words).toEqual(['Record Here', 'Choose a File', 'Use the Camera', 'Write It Here', 'Paste a Link']);
    expect(html).toMatch(/class="af-peek-btn" data-peek="recording"/);
    expect(AssignFormPeek.togetherHtml(w, true)).toContain('Start or Join a Group');
    expect(AssignFormPeek.togetherHtml(w, false)).toBe('');
    const photos = form({ ...BASE, students_send: 'photos', takes_writing: false });
    expect(AssignFormPeek.sendHtml(photos)).toContain('Take a photo of each page.');
    expect(AssignFormPeek.sendHtml(form())).toBe('');
  });
});

describe('saving', () => {
  it('writes the plan’s keys, and a quiz writes neither', () => {
    const w = form({ ...BASE, students_send: 'photos_files' });
    press(w, 'kind', 'recording');
    press(w, 'kind', 'link');
    press(w, 'rec_len', 'up');
    press(w, 'rec_per', 'each');
    AssignFormGroups.press('own_on', 'yes', w);
    AssignFormGroups.press('own_step', 'up', w);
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
