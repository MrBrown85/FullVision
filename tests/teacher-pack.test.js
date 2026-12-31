/**
 * The iPhone teacher app's engine (docs/plans/swift-teacher-app-plan.md, Stage 1; docs/decisions/
 * 2026-12-19-teacher-app-web-data-layer.md): the phone page's data layer and shared/calc.ts, packed by
 * scripts/build-teacher-pack.mjs and run with only what the app gives Apple's JavaScript engine.
 * - Its grades are the golden grades (tests/fixtures/golden-grades.json), for Demo Mode's class made by the web's own
 *   Demo Mode and for a class loaded from the server as the web page loads it.
 * - A mark saved offline is kept through a restart and sent once when the phone is back online; in Demo Mode it is
 *   kept and nothing is sent.
 * - A page of work added offline does the same: kept through a restart, uploaded once, handed in, then let go.
 * - An assessment made on the phone's New Assessment offline does too, with what was chosen on the form.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { fakeHost, runPack } from './helpers/teacher-pack.js';

// Demo Mode: no one signed in, and any request is a fault.
function demoHost() {
  const host = fakeHost();
  host.signedIn = false;
  return host;
}

describe('the teacher app engine', () => {
  // Two pages as the app hands them over: the pictures are its own files, and JavaScript has only their names.
  const PAGES = [1, 2].map(n => ({ hash: String(n).repeat(64), width: 1200, height: 1600, n }));
  const pagesOf = (ctx, host) =>
    PAGES.map(({ n, ...page }) => {
      const [blob, thumb] = ['page ' + n, 'small ' + n].map(words => {
        const name = host.files.put(Buffer.from(words).toString('base64'), 'image/jpeg');
        return ctx.FullVisionTeacher.file(name, words.length, 'image/jpeg');
      });
      return { ...page, blob, thumb };
    });
  const uploads = host => host.requests.filter(r => r.path.startsWith('/storage/v1/object/student-photos/'));

  describe('reads an address as a browser does', () => {
    const PARTS = 'href origin protocol username password host hostname port pathname search hash'.split(' ');
    let ctx;
    beforeAll(async () => {
      ({ ctx } = await runPack({ host: demoHost() }));
    });
    /** Its parts as given, then with the name and password taken out (bulletinLinkShown). Null when it is refused. */
    const read = (URL, address) => {
      try {
        const url = new URL(address);
        const given = PARTS.map(part => url[part]);
        [url.username, url.password] = ['', ''];
        return [given, PARTS.map(part => url[part])];
      } catch {
        return null;
      }
    };

    it.each([
      'https://www.example.com/news/story?id=12&page=2#top',
      'https://docs.example.com/a/b-c_d/edit?usp=sharing',
      'https://example.com/a?list[]=1|2&x={y}#a b',
      'https://example.com/a?b\\c#d\\e',
      'https://example.com?#',
      'HTTPS://WWW.Example.COM/Path',
      'https:example.com/a',
      'https:/example.com/a',
      'https:////example.com/a',
      'https:\\\\example.com\\a\\b',
      'https://example.com\\@example.org/a',
      'https://example.com\\.example.org/',
      'https://XN--cole-9oa.example.com/',
      'https://name@example.org/a',
      'https://name:word@example.org/a',
      'https://name:@example.org/a',
      'https://:word@example.org/a',
      'https://@example.org/a',
      'https://name@example.org:8443/a?b#c',
      'https://example.com/@name/a:b',
      'http://example.com:80/a',
      'https://example.com:443/a',
      'https://example.com:80/a',
      'https://example.com:/a',
      'https://example.com:0080/a',
      ' \u0001https://example.com/a\n',
      'ht\ntps://exam\tple.com/a\r\nb?c\td',
      'https://example.com/a/./b/../c/%2e%2E/d/..',
      'https://example.com/é/ü?ñ=ç#ö',
      'https://example.com/%zz%20/"<>^`{}|\'',
      // Half of a character that takes two.
      'https://example.com/a\ud83d/b',
      'https://example.com/a?b=\ude00&c',
      'http://127.0.0.1:8347/a',
      'http://localhost:8347/a',
    ])('%j', address => {
      const browser = read(URL, address);
      expect(browser).not.toBeNull();
      expect(read(ctx.URL, address)).toEqual(browser);
    });

    it('refuses what a browser does', () => {
      const none = ['', 'example.com', 'https://', 'https://name@', 'https://a b.com', 'https://example.com:65536'];
      for (const address of [...none, 'https://example.com:8a', 'https://[example.com]', 'https://256.1.1.1'])
        expect([address, read(URL, address), read(ctx.URL, address)]).toEqual([address, null, null]);
    });

    // A browser takes these. Here they are refused, since they could be read another way.
    it.each([
      ['letters outside a to z in the name, with no app to ask', 'https://école.example.com/'],
      ['a name in code beside letters outside a to z, with no app to ask', 'https://xn--cole-9oa.écoles.example.com/'],
      ['a name with a % in it', 'https://ex%61mple.com/'],
      ['a name with other marks in it', 'https://a!b.example.com/'],
      ['a number in place of a name, not written as four', 'http://127.1/'],
      ['a number in brackets', 'http://[::1]/'],
      ['a user name with other marks in it', 'https://a;b@example.com/'],
    ])('refuses %s', (_, address) => {
      expect(read(URL, address)).not.toBeNull();
      expect(read(ctx.URL, address)).toBeNull();
    });
  });

  it('reads a web address as a browser does, and fetches a picture for a screen to show', async () => {
    const host = demoHost();
    const { ctx } = await runPack({ host });
    const parts = u =>
      ['href', 'origin', 'protocol', 'username', 'hostname', 'port', 'pathname', 'search', 'hash'].map(k => u[k]);
    for (const address of [
      'https://www.CBC.ca',
      'http://example.com:80/a b/é?q=1&r=two words#part',
      'https://me:secret@example.com:8443/x',
      'https://phet.colorado.edu/sims/html/density/latest/density_en.html',
    ]) {
      expect(parts(new ctx.URL(address))).toEqual(parts(new URL(address)));
    }
    for (const bad of ['', 'density', 'https://', 'https://a b.com']) expect(() => new ctx.URL(bad)).toThrow();

    host.pictures['/assets/sample-work/cell-lab-liam-1.jpg'] = 'a picture';
    const blob = await (await ctx.fetch('/assets/sample-work/cell-lab-liam-1.jpg')).blob();
    const name = ctx.URL.createObjectURL(new ctx.Blob([blob], { type: 'image/jpeg' })).replace('fullvision-file:', '');
    expect(host.files.text(name)).toBe('a picture');
    expect(host.requests).toEqual([]);
  });
});
