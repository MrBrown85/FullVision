import { describe, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';

const load = file => runInThisContext(appSource(file), { filename: file });
load('s/rec-link-check.js');
const C = t => window.RecLinkCheck.check(t);

describe('a pasted link', () => {
  it('takes an https link, whatever its length or path', () => {
    expect(C('https://onedrive.live.com/recording-ep2')).toEqual({
      ok: true,
      url: 'https://onedrive.live.com/recording-ep2',
    });
    expect(C('  https://drive.google.com/file/d/abc/view?usp=sharing  ').ok).toBe(true);
    expect(C('https://youtu.be/xyz').ok).toBe(true);
  });
  it('says what to do about http', () => {
    const r = C('http://example.com/a');
    expect(r.ok).toBe(false);
    expect(r.why).toBe('http');
    expect(r.say).toMatch(/https:\/\//);
  });
  it('refuses other kinds of address, with a plain sentence', () => {
    for (const t of ['javascript:alert(1)', 'ftp://example.com/a', 'data:text/html,hi', 'file:///etc/passwd'])
      expect(C(t), t).toMatchObject({ ok: false, why: 'scheme' });
  });
  it('refuses what is not a link', () => {
    expect(C('')).toMatchObject({ ok: false, why: 'empty' });
    expect(C('   ')).toMatchObject({ ok: false, why: 'empty' });
    expect(C('my recording')).toMatchObject({ ok: false, why: 'space' });
    expect(C('onedrive.live.com/recording')).toMatchObject({ ok: false, why: 'bad' });
    expect(C('https://localhost/x')).toMatchObject({ ok: false, why: 'bad' });
    expect(C('https://user:pw@example.com/x')).toMatchObject({ ok: false, why: 'bad' });
    expect(C('https://' + 'a'.repeat(2100) + '.com')).toMatchObject({ ok: false, why: 'long' });
  });
});
