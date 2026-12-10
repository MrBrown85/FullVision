/**
 * Bulletins on the phone (teacher-mobile/tab-bulletins.js, slice B1f): the
 * feed's model (kind, time, the Seen line, newest first), and the fourth tab,
 * on since B1g whatever an old `fv-build-bulletins` key on the device says.
 */
import './setup-mobile.js';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { runInThisContext } from 'vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';

const root = resolve(__dirname, '..');
runInThisContext(readFileSync(resolve(root, 'teacher-mobile/tab-bar.js'), 'utf-8'), {
  filename: 'teacher-mobile/tab-bar.js',
});
const MB = globalThis.MBulletins;
const MTabBar = globalThis.MTabBar;

const NOW = new Date(2026, 10, 18, 10, 30); // Wed, Nov 18, 10:30 a.m.
const at = (d, h, m = 0) => new Date(2026, 10, d, h, m).toISOString();

function bulletin(over = {}) {
  return {
    id: 'b1',
    kind: 'announcement',
    body: 'Read the Cell Theory pages.',
    link_url: null,
    link_title: null,
    pinned: false,
    pinned_until: null,
    waiting: false,
    key: null,
    posted_at: at(18, 9, 15),
    created_at: at(18, 9, 15),
    files: [],
    seen: 18,
    can_see: 26,
    ...over,
  };
}

describe('the feed’s model', () => {
  it('names each kind as the board does', () => {
    expect(MB.kindLabel(bulletin())).toBe('Announcement');
    expect(MB.kindLabel(bulletin({ files: [{ id: 'f', kind: 'photo' }] }))).toBe('Photo of the Board');
    expect(MB.kindLabel(bulletin({ files: [{ id: 'f', kind: 'photo' }], link_url: 'https://a.ca' }))).toBe(
      'Announcement',
    );
    expect(MB.kindLabel(bulletin({ files: [{ id: 'f', kind: 'pdf' }] }))).toBe('Announcement');
    expect(MB.kindLabel(bulletin({ kind: 'reminder' }))).toBe('Reminder');
    expect(MB.kindLabel(bulletin({ kind: 'reminder', pinned_until: '2026-11-19' }))).toBe(
      'Reminder · Until Thu, Nov 19',
    );
  });

  it('heads each day: Today, Yesterday, the weekday, then the date', () => {
    expect(MB.dayLabel(new Date(NOW.getTime() - 20000).toISOString(), NOW)).toBe('Today');
    expect(MB.dayLabel(at(18, 0, 5), NOW)).toBe('Today');
    expect(MB.dayLabel(at(17, 14), NOW)).toBe('Yesterday');
    expect(MB.dayLabel(at(16, 14), NOW)).toBe('Monday');
    expect(MB.dayLabel(at(12, 14), NOW)).toBe('Thursday');
    expect(MB.dayLabel(at(3, 14), NOW)).toBe('Tue, Nov 3');
    expect(MB.dayLabel(null, NOW)).toBe('');
  });

  it('the Seen line: Seen by N of M with the Not Seen part, Seen by All, Not Seen Yet, Not Sent Yet', () => {
    expect(MB.seenLine(bulletin())).toEqual({
      waiting: false,
      text: 'Seen by 18 of 26 · 8 Not Seen',
      main: 'Seen by 18 of 26',
      rest: '8 Not Seen',
    });
    expect(MB.seenLine(bulletin({ seen: 26 })).text).toBe('Seen by All 26');
    expect(MB.seenLine(bulletin({ seen: 0 })).text).toBe('Not Seen Yet');
    expect(MB.seenLine(bulletin({ waiting: true, key: 'k' }))).toMatchObject({ waiting: true, text: 'Not Sent Yet' });
  });

  it('is newest first, a waiting bulletin by when it was made; a pinned reminder is not lifted above it', () => {
    const cards = MB.feedModel(
      [
        bulletin({ id: 'old', posted_at: at(16, 9), created_at: at(16, 9) }),
        bulletin({ id: 'pin', kind: 'reminder', pinned: true, pinned_until: '2026-11-19', posted_at: at(17, 9) }),
        bulletin({
          id: 'waiting:k1',
          key: 'k1',
          waiting: true,
          posted_at: at(18, 10, 29),
          created_at: new Date(NOW.getTime() - 5000).toISOString(),
          files: [{ id: 'waiting:k1:0', kind: 'photo', status: 'uploading', paths: [] }],
          body: '',
        }),
      ],
      NOW,
    );
    expect(cards.map(c => c.id)).toEqual(['waiting:k1', 'pin', 'old']);
    expect(cards[0]).toMatchObject({
      waiting: true,
      key: 'k1',
      kind: 'Photo of the Board',
      day: 'Today',
      photo: { id: 'waiting:k1:0', ready: false },
      seen: { text: 'Not Sent Yet' },
    });
    expect(cards[1]).toMatchObject({ kind: 'Reminder · Until Thu, Nov 19', reminder: true, day: 'Yesterday' });
  });

  it('carries a PDF’s name and pages and a link’s site', () => {
    const [c] = MB.feedModel(
      [
        bulletin({
          link_url: 'https://www.britannica.com/science/cell',
          link_title: null,
          files: [{ id: 'p', kind: 'pdf', title: 'Cell Theory Reading', page_count: 2, status: 'ready', paths: [] }],
        }),
      ],
      NOW,
    );
    expect(c.pdfs).toEqual([{ title: 'Cell Theory Reading', pages: 2 }]);
    expect(c.link).toEqual({ title: 'britannica.com', host: 'britannica.com' });
    expect(c.photo).toBe(null);
  });
});

describe('the fourth tab', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('is in the bar, last (on since B1g), whatever an old fv-build-bulletins key says', () => {
    for (const v of [null, '0', '1']) {
      if (v === null) localStorage.removeItem('fv-build-bulletins');
      else localStorage.setItem('fv-build-bulletins', v);
      expect(MTabBar.tabs()).toEqual(['students', 'observe', 'grade', 'bulletins']);
      expect(MB.on()).toBe(true);
    }
  });

  it('is remembered, and an old fv-build-bulletins key of 0 changes nothing', () => {
    MTabBar.remember('bulletins');
    expect(localStorage.getItem('td-mobile-tab')).toBe('bulletins');
    expect(MTabBar.saved()).toBe('bulletins');
    localStorage.setItem('fv-build-bulletins', '0');
    expect(MTabBar.saved()).toBe('bulletins');
  });

  it('its button: the page holds none, tab-bar.js adds it last, once', () => {
    const html = readFileSync(resolve(root, 'teacher-mobile/index.html'), 'utf-8');
    const { document } = parseHTML(html);
    const tabs = () => [...document.querySelectorAll('#m-tab-bar .m-tab-item')].map(b => b.getAttribute('data-tab'));
    expect(tabs()).toEqual(['students', 'observe', 'grade']);
    const saved = globalThis.document;
    globalThis.document = document;
    try {
      MTabBar.paint('students');
      expect(tabs()).toEqual(['students', 'observe', 'grade', 'bulletins']);
      MTabBar.paint('students');
      expect(tabs()).toEqual(['students', 'observe', 'grade', 'bulletins']);
      localStorage.setItem('fv-build-bulletins', '0');
      MTabBar.paint('students');
      expect(tabs()).toEqual(['students', 'observe', 'grade', 'bulletins']);
    } finally {
      globalThis.document = saved;
    }
  });

  it('the shell draws it through one call, and the phone loads the Bulletins files before the shell', () => {
    const shell = readFileSync(resolve(root, 'teacher-mobile/shell.js'), 'utf-8');
    expect(shell).toContain('if (window.MBulletins) html = MBulletins.tab(tab, _cid, html);');
    const html = readFileSync(resolve(root, 'teacher-mobile/index.html'), 'utf-8');
    for (const f of ['data-bulletins.js', 'bulletins-refusals.js', 'data-bulletins-demo.js', 'data-bulletins-queue.js'])
      expect(html.indexOf('shared/' + f)).toBeGreaterThan(-1);
    expect(html.indexOf('teacher-mobile/tab-bulletins.js')).toBeLessThan(html.indexOf('teacher-mobile/shell.js'));
  });

  it('a tab draw leaves Bulletins, and with the flag off returns the shell’s own screen untouched', () => {
    expect(MB.tab('students', 'c1', '<div>students</div>')).toBe('<div>students</div>');
  });
});

describe('the feed as the students’ bubbles (Teacher Bulletins Board, B)', () => {
  const MBB = globalThis.MBulletinBubbles;

  it('is oldest first, a waiting bulletin by when it was made, each drawn as seen and pressed by nobody', () => {
    const list = MBB.viewList([
      bulletin({ id: 'new', posted_at: at(18, 9, 0) }),
      bulletin({ id: 'old', posted_at: at(16, 8, 0) }),
      bulletin({ id: 'waiting:k', waiting: true, key: 'k', posted_at: null, created_at: at(18, 10, 0) }),
    ]);
    expect(list.map(b => b.id)).toEqual(['old', 'new', 'waiting:k']);
    expect(list.every(b => b.seen === true && b.fresh === false && b.reaction === null)).toBe(true);
    expect(list[2].posted_at).toBe(at(18, 10, 0));
  });

  it('carries no class counts into the student page’s drawing, and a waiting reminder is not pinned yet', () => {
    const [b] = MBB.viewList([
      bulletin({
        kind: 'reminder',
        pinned: true,
        waiting: true,
        key: 'k',
        reactions_on: true,
        reactions: { got_it: 3, done: 0, question: 1 },
      }),
    ]);
    expect(b.pinned).toBe(false);
    expect('seen_count' in b || 'reactions' in b || 'can_see' in b).toBe(false);
    const html = globalThis.StudentBulletinsView.bubble({ work: [] }, { list: [b], pictures: {}, preview: true }, b);
    // No reaction buttons for the teacher (Colin, Dec 6 2026), and no count.
    expect(b.reactions_on).toBe(false);
    expect(html).not.toContain('aria-pressed');
    expect(html).not.toMatch(/>\s*\d+\s*</);
  });

  it('keeps a file still on its way, and a posted file only once it is ready', () => {
    const [w, p] = MBB.viewList([
      bulletin({
        id: 'waiting:k',
        waiting: true,
        key: 'k',
        created_at: at(18, 8),
        files: [{ id: 'f1', kind: 'photo', status: 'uploading', paths: [] }],
      }),
      bulletin({
        id: 'p',
        files: [
          { id: 'f2', kind: 'pdf', status: 'uploading', paths: [] },
          { id: 'f3', kind: 'photo', status: 'ready', paths: ['x'] },
        ],
      }),
    ]);
    expect(w.files.map(f => f.id)).toEqual(['f1']);
    expect(p.files.map(f => f.id)).toEqual(['f3']);
  });

  it('the line under a bubble: "8 Not Seen", All Seen, Not Sent Yet with Take It Back, and no grey counts', () => {
    const open = MBB.underHtml(
      bulletin({ reactions_on: true, reactions: { got_it: 14, done: 0, question: 2 } }),
      '',
      false,
    );
    expect(open).toContain('data-m-bulletin="seen"');
    expect(open).toContain('>8 Not Seen<');
    expect(open).toContain('aria-label="Seen by 18 of 26 · 8 Not Seen"');
    expect(open).not.toContain('Got It');
    expect(open).not.toContain('m-bubble-reacts');
    expect(MBB.underHtml(bulletin({ seen: 26 }), '', false)).toContain('All Seen');
    const wait = MBB.underHtml(bulletin({ waiting: true, key: 'k1' }), '', true);
    expect(wait).toContain('Not Sent Yet');
    expect(wait).toContain('data-m-bulletin="take-back" data-key="k1"');
    expect(MBB.underHtml(bulletin({ waiting: true, key: 'k1' }), '', false)).not.toContain('Take It Back');
    expect(MBB.underHtml(bulletin(), 'It could not be deleted.', false)).toContain(
      'role="status">It could not be deleted.',
    );
  });

  it('escapes the words it draws', () => {
    expect(MBB.underHtml(bulletin(), '<b>x</b>', false)).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});

describe('Edit and Delete behind ⋯ (bulletins-edit.js)', () => {
  const MBB = globalThis.MBulletinBubbles;
  const ME = globalThis.MBulletinsEdit;

  it('a sent bulletin has ⋯ after its Seen line; one still on the phone has Take It Back instead', () => {
    const sent = MBB.underHtml(bulletin({ id: 'b9' }), '', false);
    expect(sent).toContain('data-m-bulletin="more" data-id="b9"');
    expect(sent).toContain('aria-label="Edit or Delete This Bulletin"');
    expect(sent.indexOf('data-m-bulletin="seen"')).toBeLessThan(sent.indexOf('data-m-bulletin="more"'));
    expect(MBB.underHtml(bulletin({ waiting: true, key: 'k1' }), '', true)).not.toContain('data-m-bulletin="more"');
  });

  it('the action sheet: its words for a name, Edit, then Delete This Bulletin in red, then Cancel', () => {
    const html = ME.menuHtml(bulletin({ id: 'b9', body: 'Bring your <lab> book' }));
    expect(html).toContain('Bring your &lt;lab&gt; book');
    expect(html.indexOf('data-m-bulletin="edit" data-id="b9"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-m-bulletin="edit"')).toBeLessThan(html.indexOf('data-m-bulletin="delete"'));
    expect(html).toMatch(/is-danger" data-m-bulletin="delete" data-id="b9"/);
    expect(html).toContain('>Delete This Bulletin<');
    expect(html).toContain('data-m-bulletin="close">Cancel<');
    expect(ME.name(bulletin({ body: '', files: [{ id: 'f', kind: 'photo' }] }))).toBe('Photo of the Board');
    expect(ME.name(bulletin({ body: 'x'.repeat(80) }))).toHaveLength(60);
  });

  it('Edit starts from the bulletin; Stays Pinned Until only while it is pinned', () => {
    const d = ME.draftOf(
      bulletin({
        kind: 'reminder',
        pinned: true,
        pinned_until: '2026-11-20',
        assessment_id: 'a1',
        link_url: 'https://a.ca',
        link_title: 'A',
        reactions_on: true,
      }),
    );
    expect(d).toMatchObject({
      editId: 'b1',
      kind: 'reminder',
      body: 'Read the Cell Theory pages.',
      until: '2026-11-20',
      assessmentId: 'a1',
      linkOn: true,
      linkUrl: 'https://a.ca',
      linkTitle: 'A',
      reactions: true,
      files: [],
    });
    expect(ME.draftOf(bulletin({ kind: 'reminder', pinned: false, pinned_until: '2026-11-20' })).until).toBe('');
  });

  it('Save sends only what changed, as the desktop does', () => {
    const b = bulletin({ kind: 'reminder', pinned: true, pinned_until: '2026-11-20', reactions_on: false });
    const d = ME.draftOf(b);
    expect(ME.patchOf(d, b)).toEqual({});
    d.body = '  Read pages 4 to 9.  ';
    d.until = '2026-11-21';
    d.reactions = true;
    expect(ME.patchOf(d, b)).toEqual({ body: 'Read pages 4 to 9.', pinned_until: '2026-11-21', reactions_on: true });
    const linked = bulletin({ link_url: 'https://a.ca', link_title: 'A' });
    const off = Object.assign(ME.draftOf(linked), { linkOn: false });
    expect(ME.patchOf(off, linked)).toEqual({ link_url: null });
    // An announcement has no date or linked assessment to send.
    expect(
      ME.patchOf(Object.assign(ME.draftOf(bulletin()), { until: '2026-11-21', assessmentId: 'a' }), bulletin()),
    ).toEqual({});
  });

  it('an edit lists the bulletin’s own files, each with Remove, and leaves out one taken off', () => {
    const b = bulletin({
      files: [
        { id: 'f1', kind: 'pdf', title: 'Cell <Theory>', page_count: 2 },
        { id: 'f2', kind: 'photo', title: 'Board', page_count: 1 },
      ],
    });
    const html = ME.filesHtml(b, ['f2']);
    expect(html).toContain('PDF · Cell &lt;Theory&gt; · 2 Pages');
    expect(html).toContain('data-m-bulletin="drop-kept" data-id="f1"');
    expect(html).not.toContain('Board');
  });

  it('a change of kind goes with the edit (shared bulletinEditPatch)', () => {
    const b = bulletin({ kind: 'reminder', pinned: true, pinned_until: '2026-11-20', assessment_id: 'a1' });
    const d = ME.draftOf(b);
    expect(d.removed).toEqual([]);
    d.kind = 'announcement';
    expect(ME.patchOf(d, b)).toEqual({ kind: 'announcement', pinned: false, pinned_until: null, assessment_id: null });
  });

  it('the Edit sheet: the kind to choose, the bulletin’s files, Add a File and Save', () => {
    const b = bulletin({ files: [{ id: 'f1', kind: 'photo', title: 'Board', page_count: 1 }] });
    const html = globalThis.MBulletinsWrite.html({
      d: ME.draftOf(b),
      eb: b,
      returned: '',
      today: '2026-11-18',
      assessments: [],
    });
    expect(html).toContain('>Edit Bulletin<');
    expect(html).toContain('data-m-bulletin="kind" data-kind="reminder"');
    expect(html).toContain('data-m-bulletin="drop-kept" data-id="f1"');
    expect(html).toContain('m-bulletin-file-input');
    expect(html).toContain('data-m-bulletin="save"');
  });
});

describe('Pin, Unpin and Share behind ⋯, on a reminder (bulletins-edit.js)', () => {
  const ME = globalThis.MBulletinsEdit;
  const titles = html => [...html.matchAll(/m-tg-menu-title">([^<]*)</g)].map(m => m[1]);

  it('a pinned reminder: Edit, Unpin, Share, Delete This Bulletin; an unpinned one has Pin', () => {
    expect(titles(ME.menuHtml(bulletin({ kind: 'reminder', pinned: true })))).toEqual([
      'Edit',
      'Unpin',
      'Share',
      'Delete This Bulletin',
    ]);
    expect(titles(ME.menuHtml(bulletin({ kind: 'reminder', pinned: false })))).toEqual([
      'Edit',
      'Pin',
      'Share',
      'Delete This Bulletin',
    ]);
  });

  it('an announcement has neither: its pin changes nothing students see', () => {
    expect(titles(ME.menuHtml(bulletin({ pinned: true })))).toEqual(['Edit', 'Delete This Bulletin']);
  });

  it('Share hands over the words, then the link with its name; a reminder with nothing to share has no Share', () => {
    expect(ME.shareText(bulletin({ body: ' Bring your form. ', link_url: 'https://a.ca/f', link_title: 'Form' }))).toBe(
      'Bring your form.\nForm: https://a.ca/f',
    );
    expect(ME.shareText(bulletin({ body: '', link_url: 'https://a.ca' }))).toBe('https://a.ca');
    expect(
      titles(ME.menuHtml(bulletin({ kind: 'reminder', body: '', files: [{ id: 'f', kind: 'photo' }] }))),
    ).not.toContain('Share');
  });
});

describe('Pin, Unpin and Share behind ⋯, on a reminder (bulletins-edit.js)', () => {
  const ME = globalThis.MBulletinsEdit;
  const titles = html => [...html.matchAll(/m-tg-menu-title">([^<]*)</g)].map(m => m[1]);

  it('a pinned reminder: Edit, Unpin, Share, Delete This Bulletin; an unpinned one has Pin', () => {
    expect(titles(ME.menuHtml(bulletin({ kind: 'reminder', pinned: true })))).toEqual([
      'Edit',
      'Unpin',
      'Share',
      'Delete This Bulletin',
    ]);
    expect(titles(ME.menuHtml(bulletin({ kind: 'reminder', pinned: false })))).toEqual([
      'Edit',
      'Pin',
      'Share',
      'Delete This Bulletin',
    ]);
  });

  it('an announcement has neither: its pin changes nothing students see', () => {
    expect(titles(ME.menuHtml(bulletin({ pinned: true })))).toEqual(['Edit', 'Delete This Bulletin']);
  });

  it('Share hands over the words, then the link with its name; a reminder with nothing to share has no Share', () => {
    expect(ME.shareText(bulletin({ body: ' Bring your form. ', link_url: 'https://a.ca/f', link_title: 'Form' }))).toBe(
      'Bring your form.\nForm: https://a.ca/f',
    );
    expect(ME.shareText(bulletin({ body: '', link_url: 'https://a.ca' }))).toBe('https://a.ca');
    expect(
      titles(ME.menuHtml(bulletin({ kind: 'reminder', body: '', files: [{ id: 'f', kind: 'photo' }] }))),
    ).not.toContain('Share');
  });
});
