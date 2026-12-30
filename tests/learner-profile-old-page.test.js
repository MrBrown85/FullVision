/** Tests of the old computer app (teacher/), from tests/learner-profile.test.js. They go with it. */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';

const CID = 'course-lp';
const T = id => QUESTIONNAIRE_TEMPLATES.find(t => t.id === id);

function questionnaire(id, tid, extra) {
  const t = T(tid);
  return Object.assign(
    {
      id,
      course_id: CID,
      kind: t.kind,
      title: t.title,
      theme: t.theme || null,
      template_id: tid,
      is_on: true,
      questions: t.questions.map((q, i) =>
        Object.assign(
          { id: id + '-' + (i + 1), core_ids: [], options: {}, repeated_key: null, teacher_only: false },
          q,
        ),
      ),
    },
    extra,
  );
}

function answersFor(q, byNumber) {
  const out = {};
  Object.keys(byNumber).forEach(n => {
    const v = byNumber[n];
    out[q.id + '-' + n] =
      typeof v === 'string'
        ? { num: null, text: v, json: null }
        : Array.isArray(v)
          ? { num: null, text: v.join(', '), json: v }
          : v;
  });
  return out;
}

function seed() {
  const about = questionnaire('qa', 'about-me');
  const refl = questionnaire('qr', 'core-8-1', { report_period: 1 });
  const goal = questionnaire('qg', 'goal-checkin', { parent_id: 'qr' });
  localStorage.setItem('gb-questionnaires-' + CID, JSON.stringify([about, refl, goal]));
  localStorage.setItem(
    'gb-responses-' + CID,
    JSON.stringify({
      qa: {
        e1: [
          {
            id: 'r1',
            submitted_at: '2025-09-16T18:00:00Z',
            answers: answersFor(about, {
              1: 'HAR-jote',
              2: ['English', 'Punjabi'],
              3: ['In a group'],
              4: 'Cricket <b>with</b> cousins',
              5: 'Building things',
              7: 'Study 15 min after school\n- ask when stuck',
              8: 'Tired in the mornings',
            }),
          },
        ],
      },
      qr: {
        e1: [
          {
            id: 'r2',
            submitted_at: '2025-11-07T18:00:00Z',
            answers: answersFor(refl, {
              1: { num: null, text: 'funny · family', json: ['funny', '', '', 'family'] },
              3: { num: null, text: 'x', json: { levels: { PAR: 1, PPI: 3 }, why: { PPI: 'Family is everything' } } },
            }),
          },
        ],
      },
      qg: {
        e1: [
          {
            id: 'r3',
            submitted_at: '2025-11-07T18:00:00Z',
            answers: answersFor(goal, {
              1: { num: 1, text: 'Not Started', json: null },
              2: 'study earlier',
              3: 'PAR',
              4: 'turn stuff in',
            }),
          },
        ],
      },
    }),
  );
}

describe('LearnerProfile', () => {
  let originals;
  let doc;
  beforeEach(() => {
    localStorage.clear();
    originals = { isDemoMode: globalThis.isDemoMode };
    globalThis.isDemoMode = () => true;
    Questionnaires._reset();
    StudentVoice._reset();
    seed();
    doc = parseHTML('<!doctype html><html><body></body></html>').document;
  });
  afterEach(() => {
    globalThis.isDemoMode = originals.isDemoMode;
  });

  function opts() {
    const model = StudentVoice.profile(StudentVoice.entries(CID, 'e1'));
    return {
      model,
      first: 'Harjot',
      initials: 'HG',
      classLabel: 'Science 8 · Block B',
      grade: '8',
      pronouns: 'he/him',
      courseName: 'Science 8',
      aboutOn: true,
      goalCount: LearnerProfile.goalCount(model),
    };
  }
  const mount = html => {
    const box = doc.createElement('div');
    box.innerHTML = html;
    return box;
  };

  it('the ID card: the stressed part of the name in bold, languages, how they learn, jump links', () => {
    const box = mount(LearnerProfile.idCardHtml(opts()));
    expect(box.querySelector('.id-band').textContent).toBe('Science 8 · Block BGrade 8');
    expect(box.querySelector('.id-say strong').textContent).toBe('HAR');
    expect(box.querySelector('.id-say').textContent).toBe('Say it HAR-jote');
    expect([...box.querySelectorAll('.id-facts .stu-chip')].map(c => c.textContent)).toEqual(['English', 'Punjabi']);
    expect(box.textContent).toContain('In a group');
    expect([...box.querySelectorAll('.id-jump a')].map(a => a.textContent)).toEqual([
      'About Me Sep 16',
      'Goals 2 set',
      'Reflections Nov 7',
    ]);
    expect(box.querySelector('.id-private-text').textContent).toBe('Tired in the mornings');
    expect(box.querySelector('.id-private-foot').textContent).toContain('Only you see this.');
  });

  // Pin (S10-T1): the jump links' exact markup and order, from the section
  // list. A section added later (Reflections on Feedback) joins this list.
  it('the jump links, in order, exactly as drawn', () => {
    const nav = mount(LearnerProfile.idCardHtml(opts())).querySelector('.id-jump');
    expect(nav.outerHTML).toBe(
      '<nav class="id-jump" aria-label="On this page">' +
        '<a href="#lp-about" data-action="lpJump" data-target="lp-about">About Me <span>Sep 16</span></a>' +
        '<a href="#lp-goals" data-action="lpJump" data-target="lp-goals">Goals <span>2 set</span></a>' +
        '<a href="#lp-refl" data-action="lpJump" data-target="lp-refl">Reflections <span>Nov 7</span></a>' +
        '</nav>',
    );
    const o = opts();
    o.model = { about: null, checkin: null, reflections: [], last: null };
    o.goalCount = 0;
    expect(
      [...mount(LearnerProfile.idCardHtml(o)).querySelectorAll('.id-jump a')].map(a => [
        a.getAttribute('href'),
        a.textContent,
      ]),
    ).toEqual([
      ['#lp-about', 'About Me Not yet'],
      ['#lp-goals', 'Goals 0 set'],
      ['#lp-refl', 'Reflections Not yet'],
    ]);
  });

  it('the whole ID card is unchanged around the jump links', () => {
    const html = LearnerProfile.idCardHtml(opts());
    const at = html.indexOf('<nav class="id-jump"');
    const end = html.indexOf('</nav>') + '</nav>'.length;
    expect(html.slice(0, at)).toMatch(/^<div class="id-card"><div class="id-band"><span>Science 8 · Block B<\/span>/);
    expect(html.slice(end)).toMatch(/^<\/div><div class="id-private">/);
  });

  it('a competency reflection the teacher saved counts as a reflection on the ID card and in Reflections', () => {
    const o = opts();
    o.model = { about: null, checkin: null, reflections: [], last: null };
    o.compRefl = { count: 1, last: '2026-11-03T15:00:00.000Z' };
    const card = mount(LearnerProfile.idCardHtml(o));
    expect([...card.querySelectorAll('.id-jump a')][2].textContent).toBe('Reflections Nov 3');
    const refl = mount(LearnerProfile.reflectionsHtml(o));
    expect(refl.querySelector('.lp-none').textContent).toBe(
      'No questionnaire reflections from Harjot yet. 1 competency reflection is under Competency Goals.',
    );
    o.compRefl = { count: 0, last: null };
    expect([...mount(LearnerProfile.idCardHtml(o)).querySelectorAll('.id-jump a')][2].textContent).toBe(
      'Reflections Not yet',
    );
    expect(mount(LearnerProfile.reflectionsHtml(o)).querySelector('.lp-none').textContent).toBe(
      'No reflections from Harjot yet.',
    );
  });

  it('Reflections: the shield as bubbles with blanks shown, a step and a why for each competency', () => {
    const box = mount(LearnerProfile.reflectionsHtml(opts()));
    expect(box.querySelector('.qw-head span').textContent).toBe('Nov 7 · Self-Awareness and Goal Setting');
    const shield = box.querySelectorAll('.sh-grid .qw');
    expect(shield).toHaveLength(4);
    expect(shield[0].querySelector('.qw-b').textContent).toBe('funny');
    expect(shield[1].querySelector('.gl-none').textContent).toBe('No answer');
    const cards = box.querySelectorAll('.qw-pair .gl-card');
    expect(cards[0].querySelector('.stu-core-step.on').textContent).toBe('Beginning');
    expect(cards[0].querySelector('.gl-none').textContent).toBe('No answer');
    expect(cards[1].querySelector('.stu-core-step.on').textContent).toBe('Confident');
    expect(cards[1].querySelector('.qw-b').textContent).toBe('Family is everything');
  });
});

describe('LearnerProfile: a reflection the teacher built', () => {
  let originals;
  let doc;
  const CQ = {
    id: 'qc',
    course_id: CID,
    kind: 'custom',
    title: 'Unit 2 Exit Reflection',
    theme: 'A few questions about how the unit went.',
    template_id: null,
    is_on: true,
    questions: [
      {
        id: 'c1',
        kind: 'rating',
        prompt: 'How confident?',
        options: { levels: 5, low: 'Not Yet', high: 'Could Teach It' },
      },
      { id: 'c2', kind: 'rating', prompt: 'How ready?', options: {} },
      { id: 'c3', kind: 'section', prompt: 'Looking Ahead', options: { subtitle: 'Two more.' } },
      { id: 'c4', kind: 'date', prompt: 'When is your test?', options: {} },
      { id: 'c5', kind: 'ranking', prompt: 'Most to least helpful', options: { choices: ['Labs', 'Notes'] } },
      {
        id: 'c6',
        kind: 'likert',
        prompt: 'How often?',
        options: { statements: ['I asked', 'I checked'], choices: ['Never', 'Always'] },
      },
      { id: 'c7', kind: 'mystery', prompt: 'A new kind', options: {} },
      { id: 'c8', kind: 'text', prompt: 'Anything else?', options: {} },
    ],
  };
  beforeEach(() => {
    localStorage.clear();
    originals = { isDemoMode: globalThis.isDemoMode };
    globalThis.isDemoMode = () => true;
    Questionnaires._reset();
    StudentVoice._reset();
    seed();
    const qs = JSON.parse(localStorage.getItem('gb-questionnaires-' + CID));
    localStorage.setItem('gb-questionnaires-' + CID, JSON.stringify(qs.concat([CQ])));
    const resp = JSON.parse(localStorage.getItem('gb-responses-' + CID));
    resp.qc = {
      e1: [
        {
          id: 'rc',
          submitted_at: '2025-11-20T18:00:00Z',
          answers: {
            c1: { num: 5, text: null, json: null },
            c2: { num: 3, text: null, json: null },
            c4: { num: null, text: '2025-11-28', json: null },
            c5: { num: null, text: '1. Notes · 2. Labs', json: ['Notes', 'Labs'] },
            c6: {
              num: null,
              text: 'I checked: Always · I asked: Never',
              json: { 'I checked': 'Always', 'I asked': 'Never' },
            },
            c7: { num: null, text: null, json: { a: 'b' } },
          },
        },
      ],
    };
    localStorage.setItem('gb-responses-' + CID, JSON.stringify(resp));
    doc = parseHTML('<!doctype html><html><body></body></html>').document;
  });
  afterEach(() => {
    globalThis.isDemoMode = originals.isDemoMode;
  });

  it('counts among Reflections, newest first, with each answer in words and the section as a heading', () => {
    const model = StudentVoice.profile(StudentVoice.entries(CID, 'e1'));
    expect(model.reflections.map(e => e.kind)).toEqual(['custom', 'core_reflection']);
    const box = doc.createElement('div');
    box.innerHTML = LearnerProfile.reflectionsHtml({ model, first: 'Harjot' });
    const older = [...box.querySelectorAll('.lp-older h3')].map(h => h.textContent);
    // The teacher's description stays off the date line; the ready-made theme stays on it.
    expect(older[0]).toBe('Unit 2 Exit Reflection Nov 20');
    expect(older[1]).toBe('November Reflection Nov 7 · Self-Awareness and Goal Setting');
    const groups = [...box.querySelectorAll('.qw-group')];
    const words = [...groups[0].querySelectorAll('.qw-b')].map(b => b.textContent);
    expect(words).toEqual(['5 of 5 (Could Teach It)', '3 of 5']);
    expect(groups[1].querySelector('h3').textContent).toBe('Looking Ahead');
    expect(groups[1].querySelector('.qw-q').textContent).toBe('Two more.');
    const rest = [...groups[1].querySelectorAll('.qw')].map(f => [
      f.querySelector('figcaption').textContent,
      (f.querySelector('.qw-b') || f.querySelector('.gl-none')).textContent,
    ]);
    expect(rest).toEqual([
      ['When is your test?', 'November 28, 2025'],
      ['Most to least helpful', '1. Notes\n2. Labs'],
      ['How often?', 'I asked: Never\nI checked: Always'],
      ['A new kind', 'a: b'],
      ['Anything else?', 'No answer'],
    ]);
    // The ready-made reflection draws as it always has.
    expect(box.querySelectorAll('.sh-grid .qw')).toHaveLength(4);
    expect([...box.querySelectorAll('.stu-core-step.on')].map(s => s.textContent)).toEqual(['Beginning', 'Confident']);
  });
});
