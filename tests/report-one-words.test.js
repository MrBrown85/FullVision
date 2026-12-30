import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/* ── The page ──────────────────────────────────────────────────── */

const KEY = 'student-reflection-learning';
let stub;
let preview;

function pageHtml(wording) {
  const html = ReportBlocks.renderBlockStudentReflectionLearning('sci8', { id: 's1', firstName: 'Cece' }, { wording });
  return `<div id="rb-preview" class="studio-one"><div class="sheet-student"><div class="sheet-zoom">
<div class="report-sheet one-sheet"><div class="sheet-body"><div class="sheet-row">
<div class="sheet-cell" data-part="${KEY}">${html}</div></div></div></div></div></div></div>`;
}
function load(wording) {
  const { document: doc } = parseHTML('<!doctype html><html><body>' + pageHtml(wording) + '</body></html>');
  globalThis.document = doc;
  preview = doc.getElementById('rb-preview');
}

beforeEach(() => {
  stub = globalThis.document;
  load(null);
});
afterEach(() => {
  globalThis.document = stub;
});

describe('the printed form names what it prints', () => {
  it('marks each statement, line under it, heading, scale word and question', () => {
    expect(preview.querySelector('[data-wt="items.0.label"]').textContent).toBe('Engagement');
    expect(preview.querySelector('[data-wt="items.0.prompt"]').textContent).toContain('participate');
    expect(preview.querySelector('tr[data-whead="0"]').textContent.trim()).toBe('Learning Dispositions');
    expect(preview.querySelector('[data-wt="scale.0"]').textContent).toBe('Rarely');
    expect(preview.querySelector('[data-wt="open.0"]').textContent).toContain('strength');
    // The instructions keep {name} beside the name they print.
    const intro = preview.querySelector('[data-wt="intro"]');
    expect(intro.getAttribute('data-wraw')).toContain('{name}');
    expect(intro.textContent).toContain('Cece');
  });
});
