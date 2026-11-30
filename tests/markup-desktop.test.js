/**
 * S9-F1: Mark Up on the desktop (teacher/markup.js), in the grader's work
 * pane (the board "The Grader With Mark Up Built In", Nov 29 2026): Mark Up
 * on the floating bar brings the tools down and the teacher draws on the
 * pages where they are, with the rubric still in use. Marks are data over
 * the photo and the stored file never changes; an erased mark is gone
 * before Return; the teacher's working marks are apart from the copy the
 * student was given, and Return gives them, through Grader.returnGrades
 * and data.js's returnWork.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, openGrader, closePages, settle } from './helpers/pin-save-paths.js';
import { click, key } from './helpers/gradebook-dom.js';

const CID = U(1);
const PIECE = U(31);
const Q = U(41);
const ANA = U(101);
const BO = U(102);
let wasDemo;

function seed({ sendWork = true, holds = true, seeMarks = true } = {}) {
  seedClass(CID, {
    students: [
      { id: ANA, firstName: 'Ana', lastName: 'Avila' },
      { id: BO, firstName: 'Bo', lastName: 'Bell' },
    ],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: PIECE, title: 'Lab', tagIds: [Q], date: '2026-10-20' }],
    courseConfigs: { student_page_enabled: true, return_grades: holds ? 'on_return' : 'on_save' },
  });
  const file = (id, n) => ({
    id,
    page: n,
    path: 'lab-p' + n + '.jpg',
    thumb_path: 'lab-p' + n + '-t.jpg',
    sha256: 'hash-' + id,
  });
  saveDemoStudentWork(CID, {
    course: { send_work: sendWork },
    assessments: [{ id: PIECE, students_send: 'photos', students_see_markup: seeMarks }],
    submissions: [
      {
        id: 'w1',
        assessment_id: PIECE,
        enrollment_id: ANA,
        version: 1,
        state: 'sent',
        sent_by: 'student',
        sent_at: '2026-10-30T20:41:00Z',
        files: [file('a1', 1), file('a2', 2)],
      },
    ],
  });
}

// The work pane, which holds Mark Up's tools and the pages they draw on.
const mk = () => document.querySelector('#grader-overlay .grader-work');
const tray = () => mk().querySelector('.grader-markup-tray');
const surface = (n = 1) => mk().querySelector('.grader-work-surface[data-page="' + n + '"]');
const working = (fileId = 'a1') => getPageMarkup(CID, fileId).marks.marks;
const given = () => getStudentMarkup(CID, ANA, PIECE).files;

// Each page on screen is 1000 by 1294 from the window's top left.
function layOut() {
  [1, 2].forEach(n => {
    surface(n).getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 1000,
      height: 1294,
      right: 1000,
      bottom: 1294,
    });
  });
}
function pointer(type, x, y, n = 1) {
  // linkedom's own event, with the place on it.
  const ev = new document.defaultView.Event(type, { bubbles: true, cancelable: true });
  Object.assign(ev, { clientX: x, clientY: y, button: 0, pointerId: 1 });
  surface(n).dispatchEvent(ev);
}
function draw(points) {
  pointer('pointerdown', points[0][0], points[0][1]);
  points.slice(1).forEach(p => pointer('pointermove', p[0], p[1]));
  pointer('pointerup', points[points.length - 1][0], points[points.length - 1][1]);
}
function tool(name) {
  click(tray().querySelector('[data-mk-tool="' + name + '"]'));
}
const markUpButton = () => mk().querySelector('[data-grader="work-markup"]');
function openMarkUp(opts) {
  const overlay = openGrader(() => seed(opts), CID, PIECE, ANA);
  click(overlay.querySelector('[data-grader="work-markup"]'));
  layOut();
  return overlay;
}

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  if (window.MarkUp.isOpen()) window.MarkUp.close();
  closePages();
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.restoreAllMocks();
});

describe('Mark Up’s tools', () => {
  it('come down under the bar, over the pages, named as the board names them', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    const pages = [...overlay.querySelectorAll('.grader-work-img')];
    expect(tray().hasAttribute('hidden')).toBe(true);
    expect(markUpButton().getAttribute('aria-expanded')).toBe('false');
    click(markUpButton());
    await settle();
    expect(window.MarkUp.isOpen()).toBe(true);
    // No screen of its own: the same pages, in the same pane, under the tools.
    expect(document.querySelector('.markup-overlay')).toBeNull();
    expect([...overlay.querySelectorAll('.grader-work-img')]).toEqual(pages);
    expect(mk().classList.contains('is-marking')).toBe(true);
    expect(tray().hasAttribute('hidden')).toBe(false);
    expect(markUpButton().classList.contains('is-on')).toBe(true);
    expect(markUpButton().getAttribute('aria-expanded')).toBe('true');
    expect(tray().getAttribute('aria-label')).toBe('Mark Up tools');
    // The Hand first, to move the work (Colin, Nov 30 2026; teacher/grader-pan.js).
    expect([...tray().querySelectorAll('[data-mk-tool]')].map(b => b.textContent)).toEqual([
      'Hand',
      'Pen',
      'Highlight',
      'Note',
      'Tick',
      'Cross',
      'Eraser',
    ]);
    expect([...tray().querySelectorAll('[data-mk-color]')].map(b => b.getAttribute('aria-label'))).toEqual([
      'Red',
      'Green',
      'Blue',
    ]);
    expect(tray().querySelector('[data-mk-tool="pen"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(tray().querySelector('[data-mk-tool="pen"]'));
    // Who sees the marks, on a chip; the whole sentence on hover. No Notes on This Page panel.
    expect(tray().querySelector('.markup-sees').textContent).toBe('Shown on Return');
    expect(tray().querySelector('.markup-sees').title).toBe('Ana sees these marks and notes when you return the work.');
    expect(overlay.querySelector('.markup-side')).toBeNull();
    // A second press puts them away.
    click(markUpButton());
    expect(window.MarkUp.isOpen()).toBe(false);
    expect(mk().classList.contains('is-marking')).toBe(false);
    expect(markUpButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('say when the student sees the marks at once, and when not at all', () => {
    openMarkUp({ holds: false });
    expect(tray().querySelector('.markup-sees').textContent).toBe('Shown Right Away');
    expect(tray().querySelector('.markup-sees').title).toBe('Ana sees these marks and notes as soon as you make them.');
    window.MarkUp.close();
    closePages();
    openMarkUp({ seeMarks: false });
    expect(tray().querySelector('.markup-sees').textContent).toBe('Not Shown');
    expect(tray().querySelector('.markup-sees').title).toBe(
      'Ana won’t see these marks. Students See Your Mark Up is off for this piece.',
    );
  });

  it('have no button with nothing in; work that is in can be marked up with Send Work off', () => {
    let overlay = openGrader(() => seed({ sendWork: false }), CID, PIECE, ANA);
    expect(overlay.querySelector('[data-grader="work-markup"]')).not.toBeNull();
    closePages();
    overlay = openGrader(seed, CID, PIECE, BO);
    expect(overlay.querySelector('[data-grader="work-markup"]') === null).toBe(true);
  });
});

describe('drawing', () => {
  it('a pen line is saved as data over the page; the stored photo is unchanged', async () => {
    openMarkUp();
    const before = JSON.stringify(getStudentSubmission(CID, ANA, PIECE));
    draw([
      [100, 647],
      [300, 647],
      [500, 776.4],
    ]);
    await settle();
    expect(working()).toEqual([
      expect.objectContaining({
        type: 'pen',
        color: 'red',
        points: [
          [0.1, 0.5],
          [0.3, 0.5],
          [0.5, 0.6],
        ],
      }),
    ]);
    expect(JSON.stringify(getStudentSubmission(CID, ANA, PIECE))).toBe(before);
    // Drawn on the page itself, over its picture.
    expect(surface().querySelector('.markup-layer-host .markup-layer polyline')).not.toBeNull();
    expect(surface().querySelector('.markup-layer-host').previousElementSibling.className).toBe('grader-work-img');
  });

  it('Highlight, Tick and Cross in the colour chosen', async () => {
    openMarkUp();
    click(tray().querySelector('[data-mk-color="blue"]'));
    tool('highlight');
    draw([
      [100, 100],
      [400, 100],
    ]);
    tool('tick');
    pointer('pointerdown', 200, 300);
    click(tray().querySelector('[data-mk-color="green"]'));
    tool('cross');
    pointer('pointerdown', 600, 300);
    await settle();
    expect(working().map(m => [m.type, m.color])).toEqual([
      ['highlight', 'blue'],
      ['tick', 'blue'],
      ['cross', 'green'],
    ]);
  });

  it('a note is placed at its pin, written there, and its words show beside the pin, escaped', async () => {
    openMarkUp();
    tool('note');
    pointer('pointerdown', 500, 647);
    const box = surface().querySelector('.markup-note-edit');
    const input = box.querySelector('.markup-note-input');
    expect(box.style.left).toBe('50%');
    expect(box.style.top).toBe('50%');
    expect(input.getAttribute('maxlength')).toBe('500');
    expect(document.activeElement).toBe(input);
    // The pin waits while the words are written.
    expect(surface().querySelector('.markup-pin.is-pending')).not.toBeNull();
    // Nothing is saved for an empty note.
    click(box.querySelector('[data-mk="note-save"]'));
    expect(working()).toEqual([]);
    input.value = '  Is this a <reason>?  ';
    click(box.querySelector('[data-mk="note-save"]'));
    await settle();
    expect(working()).toEqual([expect.objectContaining({ type: 'note', x: 0.5, y: 0.5, text: 'Is this a <reason>?' })]);
    expect(surface().querySelector('.markup-note-edit')).toBeNull();
    expect(surface().querySelector('.markup-layer text').textContent).toBe('1');
    // The board's callout: the words on the page at the pin, escaped. With the side panel gone
    // the callouts are where a screen reader reads the notes too.
    const callout = surface().querySelector('.markup-callouts .markup-callout');
    expect(callout.closest('.markup-callouts').getAttribute('aria-hidden')).toBe(null);
    expect(callout.style.left).toBe('50%');
    expect(callout.style.top).toBe('50%');
    expect(callout.querySelector('.markup-callout-n').textContent).toBe('1');
    expect(callout.querySelector('.markup-callout-text').innerHTML).toBe('Is this a &lt;reason&gt;?');
  });

  it('Enter saves a note; Escape puts it away and leaves the tools down', async () => {
    openMarkUp();
    tool('note');
    pointer('pointerdown', 100, 100);
    surface().querySelector('.markup-note-input').value = 'Why?';
    key(surface().querySelector('.markup-note-input'), 'Enter');
    pointer('pointerdown', 200, 200);
    key(surface().querySelector('.markup-note-input'), 'Escape');
    await settle();
    expect(window.MarkUp.isOpen()).toBe(true);
    expect(window.PageAssignments.graderOpen()).toBe(true);
    expect(surface().querySelector('.markup-note-input')).toBeNull();
    expect(working().map(m => m.text)).toEqual(['Why?']);
  });

  it('Undo and Redo, by button and by key; each is saved', async () => {
    openMarkUp();
    tool('tick');
    pointer('pointerdown', 100, 100);
    pointer('pointerdown', 200, 200);
    await settle();
    expect(tray().querySelector('[data-mk="redo"]').disabled).toBe(true);
    click(tray().querySelector('[data-mk="undo"]'));
    await settle();
    expect(working().length).toBe(1);
    key(mk(), 'z', { metaKey: true, shiftKey: true });
    await settle();
    expect(working().length).toBe(2);
    key(mk(), 'z', { ctrlKey: true });
    key(mk(), 'z', { ctrlKey: true });
    await settle();
    expect(working()).toEqual([]);
    expect(tray().querySelector('[data-mk="undo"]').disabled).toBe(true);
  });

  it('the Eraser takes a mark out, by a click or a drag across marks; × takes a note out', async () => {
    openMarkUp();
    tool('tick');
    pointer('pointerdown', 100, 100);
    pointer('pointerdown', 500, 100);
    pointer('pointerdown', 900, 900);
    tool('note');
    pointer('pointerdown', 500, 1000);
    surface().querySelector('.markup-note-input').value = 'Gone soon';
    click(surface().querySelector('[data-mk="note-save"]'));
    tool('eraser');
    draw([
      [100, 100],
      [500, 100],
    ]);
    await settle();
    expect(working().map(m => m.type)).toEqual(['tick', 'note']);
    const remove = surface().querySelector('[data-mk="remove-note"]');
    expect(remove.getAttribute('aria-label')).toBe('Remove Note 1');
    click(remove);
    await settle();
    expect(working().map(m => [m.type, m.x])).toEqual([['tick', 0.9]]);
    expect(surface().querySelector('.markup-callout')).toBeNull();
  });

  it('a drag on a turned page lands where the page is under the pointer', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    vi.spyOn(GraderView, 'pageAtCentre').mockReturnValue(0);
    click(overlay.querySelector('[data-grader="work-rotate"]'));
    click(overlay.querySelector('[data-grader="work-markup"]'));
    // Turned a quarter: the 1000 by 1294 page lies 1294 wide on screen.
    surface().getBoundingClientRect = () => ({ left: 0, top: 0, width: 1294, height: 1000 });
    expect(surface().closest('.grader-work-sheet').dataset.turn).toBe('90');
    tool('tick');
    pointer('pointerdown', 1294, 0);
    await settle();
    expect(working()[0]).toMatchObject({ x: 0, y: 0 });
  });

  it('every page takes marks where it is, each with its own; Undo is the page last marked', async () => {
    openMarkUp();
    tool('tick');
    pointer('pointerdown', 100, 100, 1);
    pointer('pointerdown', 200, 200, 2);
    await settle();
    expect(working('a1').length).toBe(1);
    expect(working('a2').length).toBe(1);
    click(tray().querySelector('[data-mk="undo"]'));
    await settle();
    expect(working('a1').length).toBe(1);
    expect(working('a2')).toEqual([]);
  });
});

describe('the working marks and the copy the student is given', () => {
  it('in a class that holds grades nothing reaches the student until Return; a mark erased before then never does', async () => {
    const overlay = openMarkUp();
    tool('tick');
    pointer('pointerdown', 100, 100);
    tool('cross');
    pointer('pointerdown', 800, 800);
    tool('eraser');
    pointer('pointerdown', 800, 800);
    pointer('pointerup', 800, 800);
    await settle();
    expect(working().map(m => m.type)).toEqual(['tick']);
    expect(given()).toEqual([]);
    // Grade while the tools are down, then Return in the grader: the marks go with the grade.
    Grader.setLevel(CID, ANA, PIECE, Q, 3);
    window.PageAssignments.render();
    expect(window.MarkUp.isOpen()).toBe(true);
    const returns = vi.spyOn(globalThis, 'returnWork');
    click(overlay.querySelector('[data-grader="return"]'));
    expect(returns).toHaveBeenCalledWith(CID, PIECE, [ANA]);
    expect(given()).toEqual([
      {
        file_id: 'a1',
        marks: { v: 1, marks: [expect.objectContaining({ type: 'tick' })] },
        given_at: expect.any(String),
      },
    ]);
    expect(JSON.stringify(given())).not.toContain('cross');
  });

  it('marks made after a grade was returned wait, with Return and the Draft line; Return gives them', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    Grader.setLevel(CID, ANA, PIECE, Q, 3);
    Grader.returnGrades(CID, PIECE, ANA);
    window.PageAssignments.render();
    expect(overlay.querySelector('.grader-returned')).not.toBeNull();
    click(overlay.querySelector('[data-grader="work-markup"]'));
    layOut();
    tool('tick');
    pointer('pointerdown', 100, 100);
    await settle();
    // The foot follows each save, with the tools still down.
    const row = overlay.querySelector('.grader-return');
    expect(row.querySelector('.grader-draft-text').textContent).toBe('Marks saved. Not returned yet.');
    expect(window.MarkUp.isOpen()).toBe(true);
    expect(given()).toEqual([]);
    click(row.querySelector('[data-grader="return"]'));
    expect(given().length).toBe(1);
    expect(overlay.querySelector('.grader-returned')).not.toBeNull();
  });

  it('in a class that does not hold grades the student has them as they are made', async () => {
    openMarkUp({ holds: false });
    tool('tick');
    pointer('pointerdown', 100, 100);
    await settle();
    expect(given().length).toBe(1);
  });
});

describe('the grader around Mark Up', () => {
  it('the marks stay on the page when the tools go up, and the keys go back to Mark Up’s button', async () => {
    const overlay = openMarkUp();
    tool('tick');
    pointer('pointerdown', 100, 100);
    await settle();
    expect(surface().querySelector('.markup-layer .markup-tick')).not.toBeNull();
    click(markUpButton());
    const layer = overlay.querySelector('.grader-work-surface .markup-layer');
    expect(layer.querySelector('.markup-tick')).not.toBeNull();
    expect(document.activeElement).toBe(overlay.querySelector('[data-grader="work-markup"]'));
  });

  it('Escape puts the tools away first; the next Escape closes the grader. M brings them down and up', () => {
    openMarkUp();
    key(tray().querySelector('[data-mk-tool="pen"]'), 'Escape');
    expect(window.MarkUp.isOpen()).toBe(false);
    expect(window.PageAssignments.graderOpen()).toBe(true);
    key(markUpButton(), 'm');
    expect(window.MarkUp.isOpen()).toBe(true);
    key(tray().querySelector('[data-mk-tool="pen"]'), 'M');
    expect(window.MarkUp.isOpen()).toBe(false);
    // M typed in a comment is a letter.
    const overall = document.querySelector('#grader-overlay .grader-foot textarea');
    key(overall, 'm');
    expect(window.MarkUp.isOpen()).toBe(false);
    key(markUpButton(), 'Escape');
    expect(window.PageAssignments.graderOpen()).toBe(false);
  });

  it('the rubric stays in use with the tools down: a level scores, and → goes to the next student', () => {
    const overlay = openMarkUp();
    click(overlay.querySelector('[data-action="graderTagLevel"][data-tag="' + Q + '"][data-level="3"]'));
    expect((getScores(CID)[ANA] || []).filter(e => e.assessmentId === PIECE).map(e => e.score)).toEqual([3]);
    expect(window.MarkUp.isOpen()).toBe(true);
    key(tray().querySelector('[data-mk-tool="pen"]'), 'ArrowRight');
    expect(overlay.querySelector('.grader-student').textContent).toBe('Bo Bell');
    // Bo has nothing in: nowhere to mark, so the tools go up.
    expect(window.MarkUp.isOpen()).toBe(false);
  });

  it('closing the grader closes Mark Up', () => {
    openMarkUp();
    window.PageAssignments.closeGrader();
    expect(window.MarkUp.isOpen()).toBe(false);
    expect(mk()).toBeNull();
  });
});

describe('answers that come late or say no', () => {
  it('Mark Up fetches no picture of its own: it draws on the pane’s', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    await settle();
    const fetches = vi.spyOn(globalThis, 'openStudentWorkPage');
    click(overlay.querySelector('[data-grader="work-markup"]'));
    await settle();
    expect(fetches).not.toHaveBeenCalled();
  });

  it('another save that came first wins: its marks are shown and said', async () => {
    openMarkUp();
    vi.spyOn(globalThis, 'saveMarkup').mockImplementation(() =>
      Promise.resolve({
        result: 'changed',
        file_id: 'a1',
        rev: 4,
        marks: { v: 1, marks: [{ id: 'x', type: 'cross', x: 0.5, y: 0.5, color: 'red' }] },
      }),
    );
    tool('tick');
    pointer('pointerdown', 100, 100);
    await settle();
    expect(surface().querySelector('.markup-layer .markup-cross')).not.toBeNull();
    expect(surface().querySelector('.markup-layer .markup-tick')).toBeNull();
    expect(tray().querySelector('.markup-msg').textContent).toBe(
      'These marks were changed somewhere else. The newest are shown.',
    );
  });

  it('a save that says no is said on the tools’ bar, plainly', async () => {
    openMarkUp();
    vi.spyOn(globalThis, 'saveMarkup').mockImplementation(() => Promise.resolve({ result: 'not_available' }));
    tool('tick');
    pointer('pointerdown', 100, 100);
    await settle();
    expect(tray().querySelector('.markup-msg').textContent).toBe('Mark Up is not on for this class.');
    expect(tray().querySelector('.markup-msg').hidden).toBe(false);
  });

  it('each save sends the rev the last one answered, and its own key', async () => {
    openMarkUp();
    const spy = vi.spyOn(globalThis, 'saveMarkup');
    tool('tick');
    pointer('pointerdown', 100, 100);
    pointer('pointerdown', 200, 100);
    await settle();
    expect(spy.mock.calls.map(c => c[3])).toEqual([0, 1]);
    expect(spy.mock.calls[0][4]).not.toBe(spy.mock.calls[1][4]);
    expect(getPageMarkup(CID, 'a1').rev).toBe(2);
  });
});

describe('Return gives marks only where Mark Up can be on (a pin on every other Return)', () => {
  it('signed in, Return is returnGrades with the same arguments, and never returnWork', () => {
    seed();
    window.isDemoMode = () => false;
    const grades = vi.spyOn(globalThis, 'returnGrades').mockImplementation(() => ({ returned: 0 }));
    const work = vi.spyOn(globalThis, 'returnWork');
    Grader.returnGrades(CID, PIECE, ANA);
    Grader.returnGrades(CID, PIECE, [ANA, BO]);
    expect(grades.mock.calls).toEqual([
      [CID, PIECE, [ANA]],
      [CID, PIECE, [ANA, BO]],
    ]);
    expect(work).not.toHaveBeenCalled();
  });

  it('in Demo Mode with Send Work off, Return is returnGrades as before', () => {
    seed({ sendWork: false });
    const work = vi.spyOn(globalThis, 'returnWork');
    const grades = vi.spyOn(globalThis, 'returnGrades');
    Grader.returnGrades(CID, PIECE, [ANA]);
    expect(work).not.toHaveBeenCalled();
    expect(grades.mock.calls).toEqual([[CID, PIECE, [ANA]]]);
  });

  it('in Demo Mode with the build switch and Send Work on, Return gives the marks too', () => {
    seed();
    const work = vi.spyOn(globalThis, 'returnWork');
    Grader.returnGrades(CID, PIECE, [ANA]);
    expect(work.mock.calls).toEqual([[CID, PIECE, [ANA]]]);
  });
});
