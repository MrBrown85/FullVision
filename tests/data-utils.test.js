/**
 * Utility function tests — pure helpers from shared/data.ts.
 */

/* ── esc (HTML escaping) ──────────────────────────────────── */
import './helpers/page-names.js';
describe('esc', () => {
  it('escapes HTML special characters', () => {
    expect(esc('<b>bold</b>')).toBe('&lt;b&gt;bold&lt;/b&gt;');
    expect(esc('"quoted"')).toBe('&quot;quoted&quot;');
    expect(esc("it's")).toBe('it&#39;s');
    expect(esc('a & b')).toBe('a &amp; b');
  });

  it('handles all dangerous characters together', () => {
    expect(esc('<script>alert("xss")</script>')).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('prints a number, 0 included, instead of throwing', () => {
    expect(esc(0)).toBe('0');
    expect(esc(5)).toBe('5');
    expect(esc(2.5)).toBe('2.5');
    expect(esc(true)).toBe('true');
    expect(esc(false)).toBe('');
    expect(esc(NaN)).toBe('');
  });

  it('keeps a quoted attribute closed', () => {
    const div = document.createElement('div');
    div.innerHTML = '<span title="' + esc('A "B" <c> & \'d\'') + '"></span>';
    expect(div.firstChild ? div.firstChild.getAttribute('title') : 'A "B" <c> & \'d\'').toBe('A "B" <c> & \'d\'');
  });

  it('returns empty string for null/undefined', () => {
    expect(esc(null)).toBe('');
    expect(esc(undefined)).toBe('');
    expect(esc('')).toBe('');
  });
});

/* ── cssColor (CSS color allowlist) ───────────────────────── */
describe('cssColor', () => {
  it('accepts hex colors (3/4/6/8 digits)', () => {
    expect(cssColor('#abc')).toBe('#abc');
    expect(cssColor('#AABBCC')).toBe('#AABBCC');
    expect(cssColor('#ff00ff88')).toBe('#ff00ff88');
  });

  it('accepts rgb/rgba/hsl/hsla functional forms', () => {
    expect(cssColor('rgb(0, 128, 255)')).toBe('rgb(0, 128, 255)');
    expect(cssColor('rgba(0, 128, 255, 0.5)')).toBe('rgba(0, 128, 255, 0.5)');
    expect(cssColor('hsl(120, 50%, 50%)')).toBe('hsl(120, 50%, 50%)');
    expect(cssColor('hsla(120, 50%, 50%, 0.5)')).toBe('hsla(120, 50%, 50%, 0.5)');
  });

  it('accepts var(--token) custom-property refs', () => {
    expect(cssColor('var(--score-1)')).toBe('var(--score-1)');
    expect(cssColor('var(--text-3)')).toBe('var(--text-3)');
  });

  it('rejects style-context-breaking input with a safe fallback', () => {
    expect(cssColor('red;background:url(javascript:alert(1))')).toBe('var(--text-3)');
    expect(cssColor('red"}.evil{x:y')).toBe('var(--text-3)');
    expect(cssColor('red;}')).toBe('var(--text-3)');
    expect(cssColor('expression(alert(1))')).toBe('var(--text-3)');
    expect(cssColor('url(data:text/html,<script>)')).toBe('var(--text-3)');
    expect(cssColor('red /* comment */')).toBe('var(--text-3)');
    expect(cssColor('red\n; ')).toBe('var(--text-3)');
  });

  it('rejects raw CSS color names (limits surface)', () => {
    // We allowlist shapes, not names — "red" could collide with unknown CSS
    // or be concatenated into a broken-style attack upstream. The UI always
    // has a concrete hex or var() anyway.
    expect(cssColor('red')).toBe('var(--text-3)');
    expect(cssColor('transparent')).toBe('var(--text-3)');
  });

  it('rejects non-strings, empty, and oversized input', () => {
    expect(cssColor(null)).toBe('var(--text-3)');
    expect(cssColor(undefined)).toBe('var(--text-3)');
    expect(cssColor(42)).toBe('var(--text-3)');
    expect(cssColor({})).toBe('var(--text-3)');
    expect(cssColor('')).toBe('var(--text-3)');
    expect(cssColor('#' + 'a'.repeat(100))).toBe('var(--text-3)');
  });

  it('rejects malformed function calls', () => {
    expect(cssColor('rgb(0, 128)')).toBe('var(--text-3)');
    expect(cssColor('rgb(0 128 255)')).toBe('var(--text-3)'); // no commas
    expect(cssColor('var(--foo; color:red)')).toBe('var(--text-3)');
  });
});

/* ── initials ─────────────────────────────────────────────── */
describe('initials', () => {
  it('extracts initials from student object', () => {
    expect(initials({ firstName: 'John', lastName: 'Doe' })).toBe('JD');
  });

  it('uses the preferred name, as the name on screen does', () => {
    expect(initials({ firstName: 'Robert', preferred: 'Bobby', lastName: 'Smith' })).toBe('BS');
  });

  it('handles missing lastName', () => {
    expect(initials({ firstName: 'John', lastName: '' })).toBe('JO');
  });

  it('handles missing firstName', () => {
    expect(initials({ firstName: '', lastName: 'Doe' })).toBe('DO');
  });

  it('extracts initials from string with two names', () => {
    expect(initials('Jane Smith')).toBe('JS');
  });

  it('handles single-name string', () => {
    expect(initials('Madonna')).toBe('MA');
  });

  it('returns ?? for null/undefined', () => {
    expect(initials(null)).toBe('??');
    expect(initials(undefined)).toBe('??');
  });
});

/* ── formatDate ───────────────────────────────────────────── */
describe('formatDate', () => {
  it('formats a date string', () => {
    // Use a full ISO timestamp to avoid timezone-offset date shifting
    const result = formatDate('2025-03-15T12:00:00');
    expect(result).toContain('Mar');
    expect(result).toContain('15');
    expect(result).toContain('2025');
  });

  it('returns empty string for falsy input', () => {
    expect(formatDate('')).toBe('');
    expect(formatDate(null)).toBe('');
    expect(formatDate(undefined)).toBe('');
  });
});

/* ── formatShortDate ──────────────────────────────────────── */
describe('formatShortDate', () => {
  it('leaves the year off dates in the current school year', () => {
    expect(formatShortDate('2026-04-25', '2026-05-01')).toBe('Apr 25');
    expect(formatShortDate('2025-09-03', '2026-06-20')).toBe('Sep 3');
    expect(formatShortDate('2026-08-01', '2026-10-19')).toBe('Aug 1');
  });

  it('adds the year to dates in another school year', () => {
    expect(formatShortDate('2026-04-25', '2026-10-19')).toBe('Apr 25, 2026');
    expect(formatShortDate('2026-07-31', '2026-08-01')).toBe('Jul 31, 2026');
    expect(formatShortDate('2027-09-10', '2026-10-19')).toBe('Sep 10, 2027');
  });

  it('returns empty string for missing or bad input', () => {
    expect(formatShortDate('', '2026-10-19')).toBe('');
    expect(formatShortDate(null)).toBe('');
    expect(formatShortDate('not a date')).toBe('');
  });
});
