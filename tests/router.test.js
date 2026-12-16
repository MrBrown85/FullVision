/**
 * Router tests — teacher/router.js :: parseUrl, legacyUrl, isRoute, navigate
 */

var _activeElementDescriptor = Object.getOwnPropertyDescriptor(document, 'activeElement');

afterEach(() => {
  if (_activeElementDescriptor) {
    Object.defineProperty(document, 'activeElement', _activeElementDescriptor);
  } else {
    delete document.activeElement;
  }
});

describe('Router.parseUrl', () => {
  it('parses a path with params', () => {
    const result = Router.parseUrl('/student', '?id=st1&course=sci8');
    expect(result.path).toBe('/student');
    expect(result.params).toEqual({ id: 'st1', course: 'sci8' });
  });

  it('parses a path with no params', () => {
    const result = Router.parseUrl('/dashboard', '');
    expect(result.path).toBe('/dashboard');
    expect(result.params).toEqual({});
  });

  it('parses a two-part path', () => {
    expect(Router.parseUrl('/observations/starters', '').path).toBe('/observations/starters');
  });

  it('drops a trailing slash', () => {
    expect(Router.parseUrl('/gradebook/', '?course=math7').path).toBe('/gradebook');
  });

  it('defaults to /dashboard for an empty path', () => {
    expect(Router.parseUrl('', '').path).toBe('/dashboard');
    expect(Router.parseUrl(undefined, undefined).path).toBe('/dashboard');
  });

  it('decodes URL-encoded param values', () => {
    expect(Router.parseUrl('/student', '?name=John%20Doe').params.name).toBe('John Doe');
  });

  it('handles a param with an empty value', () => {
    expect(Router.parseUrl('/reports', '?filter=').params.filter).toBe('');
  });

  it('handles multiple params', () => {
    const result = Router.parseUrl('/student', '?id=s1&course=c1&tab=goals');
    expect(result.params).toEqual({ id: 's1', course: 'c1', tab: 'goals' });
  });

  it('keeps a broken %-code as typed instead of throwing', () => {
    const result = Router.parseUrl('/student', '?id=%E0%A4%A&course=c1');
    expect(result.params).toEqual({ id: '%E0%A4%A', course: 'c1' });
  });
});

describe('Router navigation flushes pending edits', () => {
  it('blurs the active input before destroying the current page', () => {
    var events = [];
    PageDashboard.destroy = () => {
      events.push('destroy');
    };

    var activeEl = {
      tagName: 'INPUT',
      isContentEditable: false,
      blur: () => {
        events.push('blur');
      },
    };
    Object.defineProperty(document, 'activeElement', {
      configurable: true,
      get: () => activeEl,
    });

    Router.navigate('/assignments', true);

    expect(events).toEqual(['blur', 'destroy']);
  });

  it('blurs contenteditable elements before route teardown', () => {
    var blurred = false;
    var activeEl = {
      tagName: 'DIV',
      isContentEditable: true,
      blur: () => {
        blurred = true;
      },
    };
    Object.defineProperty(document, 'activeElement', {
      configurable: true,
      get: () => activeEl,
    });

    Router.navigate('/reports', true);

    expect(blurred).toBe(true);
  });
});

describe('Router: a page that sends the teacher on from its init', () => {
  it('leaves the title of the page it went to', () => {
    var origReplace = history.replaceState;
    var origInit = PageDashboard.init;
    // Let the address follow replaceState, as the browser's does.
    history.replaceState = (state, title, url) => {
      var q = url.indexOf('?');
      location.pathname = q < 0 ? url : url.slice(0, q);
      location.search = q < 0 ? '' : url.slice(q);
    };
    PageDashboard.init = () => {
      PageDashboard.init = origInit;
      Router.navigate('/reports', true);
    };
    try {
      Router.navigate('/dashboard', true);
      expect(location.pathname).toBe('/reports');
      expect(document.title).toBe('FullVision \u2014 Reporting');
    } finally {
      history.replaceState = origReplace;
      PageDashboard.init = origInit;
      location.pathname = '';
      location.search = '';
    }
  });
});

describe('Router.legacyUrl', () => {
  it('turns an old hash link into a clean address', () => {
    expect(Router.legacyUrl('/teacher/app.html', '', '#/gradebook?course=sci8')).toBe('/gradebook?course=sci8');
    expect(Router.legacyUrl('/teacher/app.html', '', '#/student?id=s1&course=c1&tab=goals')).toBe(
      '/student?id=s1&course=c1&tab=goals',
    );
  });

  it('sends app.html with no route, or an empty route, to the dashboard', () => {
    expect(Router.legacyUrl('/teacher/app.html', '', '')).toBe('/dashboard');
    expect(Router.legacyUrl('/teacher/app.html', '', '#/')).toBe('/dashboard');
  });

  it('leaves a hash that is not a route alone', () => {
    expect(Router.legacyUrl('/gradebook', '?course=sci8', '#main')).toBe(null);
  });

  it('drops a trailing slash and keeps the query', () => {
    expect(Router.legacyUrl('/gradebook/', '?course=sci8', '')).toBe('/gradebook?course=sci8');
  });

  it('leaves a clean address alone', () => {
    expect(Router.legacyUrl('/reports', '?tab=questionnaire', '')).toBe(null);
  });
});

describe('Router.isRoute', () => {
  it('knows the app pages', () => {
    [
      '/dashboard',
      '/assignments',
      '/student',
      '/gradebook',
      '/observations',
      '/observations/starters',
      '/reports',
    ].forEach(p => expect(Router.isRoute(p)).toBe(true));
    expect(Router.isRoute('/gradebook/')).toBe(true);
  });

  it('does not claim other pages', () => {
    ['/login.html', '/teacher-mobile/', '/s/', '/privacy.html', '/'].forEach(p =>
      expect(Router.isRoute(p)).toBe(false),
    );
  });
});

/* The hints _loadPage adds for a feature's scripts before it runs them. The source pages (dist/) serve every file at
   its source address, so each is hinted. A built page (vite.config.mjs marks it <html data-fv-built>) has no source
   address for a module, and Vite's own loader preloads a chunk's files when its import() runs (docs/plans/
   vite-plan.md, slice 2): only a file served as written is hinted there. */
describe('Router: preload hints for scripts loaded on demand', () => {
  /* Presses `key` with its globals taken away, so the router loads its scripts, and gives the links it added.
     tests/setup.js's document has no head; one stands in for the press. Each key's files run once, so a key is
     pressed in one test only. */
  async function hintsFor(key, needs, built) {
    const links = [];
    const kept = { createElement: document.createElement, querySelector: document.querySelector };
    const had = needs.map(name => window[name]);
    document.createElement = () => ({});
    document.querySelector = sel => (built && sel === 'html[data-fv-built]' ? {} : null);
    document.head = { appendChild: el => links.push(el) };
    needs.forEach(name => (window[name] = undefined));
    try {
      Router.withScripts(key, () => {});
      // Back before the files run (a turn later), so a module's load finds what it makes; a classic file's tag is
      // added then and never answers here.
      needs.forEach((name, i) => (window[name] = had[i]));
      await new Promise(done => setTimeout(done));
    } finally {
      Object.assign(document, kept);
      delete document.head;
    }
    return links.filter(l => l.rel).map(l => [l.rel, l.href]);
  }

  it('on the source pages a module is hinted at its source address', async () => {
    expect(await hintsFor('gradesPrint', ['GradesPrint'], false)).toEqual([
      ['modulepreload', '/teacher/grades-print.js'],
    ]);
  });

  it('on a built page no module is hinted: the build has no source address for it', async () => {
    expect(await hintsFor('gradingSetupCopy', ['GradingSetupCopy', 'GradingSetupCopyDialog'], true)).toEqual([]);
  });

  it('on a built page a classic file, served as written, is still hinted', async () => {
    expect(await hintsFor('qrcode', ['qrcode'], true)).toEqual([['preload', '/vendor/qrcode.js']]);
  });
});
