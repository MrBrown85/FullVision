import { readFileSync, readdirSync } from 'fs';
import { describe, expect, it } from 'vitest';

describe('print-fonts', () => {
  /**
   * Printouts use fonts Chrome can embed. Apple's system fonts (San Francisco,
   * SF Mono) print as Type 3 fonts, a new one for every size and weight; a
   * class set of reports went to the copier as a 466 MB print job instead of
   * 48 MB. Inter, a variable font, prints as Type 3 too. The screen uses
   * --font-base (shared/fonts.css) and --font-mono, and @media print in
   * shared/styles.css swaps both for fonts
   * that embed (Helvetica Neue, Menlo; Arial, Consolas on Windows). So no
   * stylesheet names a system font except through those two tokens.
   */

  const styles = readFileSync('shared/styles.css', 'utf-8');
  const printBlock = styles.slice(
    styles.indexOf('@media print'),
    styles.indexOf('}', styles.indexOf('--font-mono:', styles.indexOf('@media print'))),
  );

  describe('print fonts', () => {
    it('swaps both font tokens for embeddable fonts in print', () => {
      expect(printBlock).toContain("--font-base: 'Helvetica Neue', Helvetica, Arial, sans-serif;");
      expect(printBlock).toContain("--font-mono: Menlo, Consolas, 'Courier New', monospace;");
    });
  });
});

describe('self-hosted-fonts', () => {
  /**
   * Every page draws in Inter from fullvision.ca (shared/fonts.css; DECISIONS,
   * "Self-hosted fonts"), so Windows shows the same letters as a Mac and no
   * font service sees who opens a page. Print keeps the embeddable stack:
   * Chrome prints a variable font as a Type 3 font. These checks fail when a
   * page stops loading the font, loads it after shared/styles.css (whose
   * print swap must win), or a stylesheet names its own sans stack again.
   */
  const fonts = readFileSync('shared/fonts.css', 'utf-8');
  const PAGES = [
    'login.html',
    'teacher-mobile/index.html',
    's/index.html',
    'health.html',
    'privacy.html',
    'index.html',
  ];

  it('serves both font files from the site itself', () => {
    const urls = [...fonts.matchAll(/url\('([^']+)'\)/g)].map(m => m[1]);
    expect(urls).toEqual(['/assets/fonts/InterVariable-4.1.woff2', '/assets/fonts/InterVariable-Italic-4.1.woff2']);
    urls.forEach(u => expect(readdirSync('assets/fonts')).toContain(u.split('/').pop()));
    expect(readdirSync('assets/fonts')).toContain('OFL.txt');
    expect(fonts.match(/font-display: swap;/g)).toHaveLength(2);
    expect(fonts).toMatch(/--font-base: 'Inter', -apple-system,/);
  });

  it('is linked by every page, before shared/styles.css', () => {
    PAGES.forEach(page => {
      const html = readFileSync(page, 'utf-8');
      const at = html.indexOf('href="/shared/fonts.css"');
      expect(at, page).toBeGreaterThan(-1);
      const styles = html.search(/href="[./]*shared\/styles\.css/);
      if (styles > -1) expect(at, page).toBeLessThan(styles);
    });
    expect(readFileSync('scripts/build-help.mjs', 'utf-8')).toContain('href="/shared/fonts.css"');
  });

  it('preloads the upright file on the pages that open first', () => {
    ['login.html', 'teacher-mobile/index.html', 's/index.html'].forEach(page =>
      expect(readFileSync(page, 'utf-8'), page).toContain(
        '<link rel="preload" href="/assets/fonts/InterVariable-4.1.woff2" as="font" type="font/woff2" crossorigin />',
      ),
    );
  });

  it('leaves no screen stylesheet with its own sans stack', () => {
    const dirs = ['teacher-mobile', 's', 'shared'];
    const bad = [];
    dirs.forEach(d =>
      readdirSync(d)
        .filter(f => f.endsWith('.css') && d + '/' + f !== 'shared/fonts.css')
        .forEach(f =>
          readFileSync(d + '/' + f, 'utf-8')
            .split('\n')
            .forEach((line, i) => {
              if (/font-family:.*(-apple-system|system-ui|'Segoe UI'|Roboto)/.test(line))
                bad.push(d + '/' + f + ':' + (i + 1));
            }),
        ),
    );
    expect(bad).toEqual([]);
  });
});
