/**
 * The late row's "End of Term" tag (teacher/assign-form-card.js): shown beside the Assignment Close Date while the
 * piece is stored Until End of Term and the box holds the term's last day; gone once the day is changed or cleared,
 * and never shown when no term holds the due date.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const list = w => AssignFormCard.listHtml(w, { due: '2026-12-01', collab: 'individual', markup: true, cid: 'c1' });
let was;
beforeEach(() => {
  was = window.termLastDay;
  window.termLastDay = () => '2026-12-18';
});
afterEach(() => {
  window.termLastDay = was;
});

describe('the End of Term tag beside the close date', () => {
  it('shows for a term piece, tied to the box', () => {
    const html = list({ students_send: 'photos', after_due: 'term', accept_until: null });
    expect(html).toContain('value="2026-12-18"');
    expect(html).toMatch(/<span class="af-sw-term-tag" id="af-accept-until-term">End of Term<\/span>/);
    expect(html).toContain('aria-describedby="af-accept-until-term"');
  });
  it('goes when another day is typed or the box is cleared', () => {
    const w = { students_send: 'photos', after_due: 'term', accept_until: null };
    AssignFormCard.closeDate(w, '2026-12-20', '2026-12-01');
    expect(w.after_due).toBe('until');
    expect(list(w)).not.toContain('af-sw-term-tag');
    const v = { students_send: 'photos', after_due: 'term', accept_until: null };
    AssignFormCard.closeDate(v, '', '2026-12-01');
    expect(v.after_due).toBe('keep');
    expect(list(v)).not.toContain('af-sw-term-tag');
  });
  it('is absent for other answers and when no term holds the due date', () => {
    expect(list({ students_send: 'photos', after_due: 'keep', accept_until: null })).not.toContain('af-sw-term-tag');
    expect(list({ students_send: 'photos', after_due: 'until', accept_until: '2026-12-18' })).not.toContain(
      'af-sw-term-tag',
    );
    window.termLastDay = () => '';
    expect(list({ students_send: 'photos', after_due: 'term', accept_until: null })).not.toContain('af-sw-term-tag');
  });
});
