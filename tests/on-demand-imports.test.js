/**
 * The app files a page fetches on demand with import() (docs/plans/es-modules-plan.md, slice 9): the curriculum
 * banks, Demo Mode's sample class, Add Work's Word converter and the Word equations. Each loader fetches its file
 * once, keeps nothing after a failed fetch (so the next ask fetches again), and answers as it did with a script tag:
 * false, nothing, or the Word reader's refusal. Each import() is answered here by vi.doMock, standing in for the
 * file: it runs the file's bridge (window.X = X) or fails as a fetch would. The browser specs fetch the real files
 * (e2e/rubric-print-bank-wording.spec.js, e2e/reports-bank-wording-on-demand.spec.js, e2e/add-work-split.spec.js).
 */
import './setup.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const FAIL = () => {
  throw new Error('Failed to fetch dynamically imported module');
};

/* Stand in for each of `paths` (from this folder) with `factory(path)`, counting the fetches. */
function answer(paths, factory) {
  const fetched = [];
  for (const path of paths)
    vi.doMock(path, () => {
      fetched.push(path);
      return factory(path);
    });
  return fetched;
}

/* Sets window names for one test and puts them back after it. */
const kept = [];
function setFor(name, value) {
  kept.push([name, Object.getOwnPropertyDescriptor(window, name)]);
  if (value === undefined) delete window[name];
  else window[name] = value;
}
afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  for (const path of [
    '../shared/bank-proficiency.js',
    '../shared/bank-comment.js',
    '../shared/seed-data.js',
    '../shared/writing-paste-lines.ts',
    '../shared/writing-paste.ts',
    '../shared/word-writing.ts',
    '../shared/word-equations.ts',
  ])
    vi.doUnmock(path);
  for (const [name, d] of kept.reverse()) {
    if (d) Object.defineProperty(window, name, d);
    else delete window[name];
  }
  kept.length = 0;
  delete document.head;
});

describe('every on-demand app file is fetched by a literal import()', () => {
  it('names the file itself, so a build that follows imports finds it', () => {
    const want = {
      'shared/competency-wording.ts': ["import('./bank-proficiency.js')", "import('./bank-comment.js')"],
      'teacher/rubric-print.ts': ["import('../shared/bank-proficiency.js')"],
      'teacher/assign-form-tips.ts': ["import('../shared/bank-core-competencies.js')"],
      'shared/comment-bank-engine.ts': ["import('../shared/bank-sets.js')", "import('../shared/comment-bank.js')"],
      'shared/data-demo.ts': ["import('./seed-data.js')"],
      'shared/word-writing.ts': ["import('./word-equations.ts')"],
      'shared/add-work-files.ts': [
        "import('./writing-paste-lines.ts')",
        "import('./writing-paste.ts')",
        "import('./word-writing.ts')",
      ],
    };
    for (const [file, calls] of Object.entries(want)) {
      const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf-8');
      for (const call of calls) expect(text, file).toContain(call);
      // No app file is fetched by a script tag any more; the vendor readers are (word-writing.js's mammoth, fflate).
      expect(text, file).not.toMatch(/type\s*=\s*'module'/);
    }
  });
});

describe('CompetencyWording.loadBank', () => {
  // First: loadBank keeps what it fetched for the page's life, and the test cannot start it afresh.
  it('fetches nothing with no page to load into', async () => {
    setFor('BANK_PROFICIENCY', undefined);
    const fetched = answer(['../shared/bank-proficiency.js', '../shared/bank-comment.js'], () => ({}));
    await expect(CompetencyWording.loadBank()).resolves.toBe(false);
    expect(fetched).toEqual([]);
  });

  it('fetches both bank files once, answers false when one fails, and fetches only that one again', async () => {
    document.head = {};
    setFor('BANK_PROFICIENCY', undefined);
    setFor('BANK_COMMENT', undefined);
    let fetched = answer(['../shared/bank-proficiency.js', '../shared/bank-comment.js'], path => {
      if (path.endsWith('bank-proficiency.js')) FAIL();
      window.BANK_COMMENT = { ids: {}, clusters: [] };
      return {};
    });
    const first = CompetencyWording.loadBank();
    expect(CompetencyWording.loadBank()).toBe(first); // one fetch while it is on its way
    await expect(first).resolves.toBe(false);
    expect(fetched.sort()).toEqual(['../shared/bank-comment.js', '../shared/bank-proficiency.js']);

    vi.doUnmock('../shared/bank-proficiency.js');
    vi.resetModules();
    fetched = answer(['../shared/bank-proficiency.js'], () => {
      window.BANK_PROFICIENCY = { ids: {}, levels: [] };
      return {};
    });
    await expect(CompetencyWording.loadBank()).resolves.toBe(true);
    expect(fetched).toEqual(['../shared/bank-proficiency.js']); // the comment bank was here already
    await expect(CompetencyWording.loadBank()).resolves.toBe(true);
    expect(fetched).toHaveLength(1);
  });
});

describe('RubricPrint.loadBankLevels, on a page without CompetencyWording', () => {
  it('answers false on a failed fetch, then fetches again and answers true', async () => {
    document.head = {};
    setFor('CompetencyWording', undefined);
    setFor('BANK_PROFICIENCY', undefined);
    answer(['../shared/bank-proficiency.js'], FAIL);
    await expect(RubricPrint.loadBankLevels()).resolves.toBe(false);

    vi.doUnmock('../shared/bank-proficiency.js');
    vi.resetModules();
    const fetched = answer(['../shared/bank-proficiency.js'], () => {
      window.BANK_PROFICIENCY = { ids: {}, levels: [] };
      return {};
    });
    await expect(RubricPrint.loadBankLevels()).resolves.toBe(true);
    await expect(RubricPrint.loadBankLevels()).resolves.toBe(true);
    expect(fetched).toHaveLength(1);
  });
});

describe("Demo Mode's sample class (_loadSeedScript)", () => {
  it('resolves on a failed fetch, keeps nothing, and fetches once when it arrives', async () => {
    setFor('DEFAULT_COURSES', undefined);
    answer(['../shared/seed-data.js'], FAIL);
    await expect(_loadSeedScript()).resolves.toBeUndefined();
    expect(window.DEFAULT_COURSES).toBeUndefined();

    vi.doUnmock('../shared/seed-data.js');
    vi.resetModules();
    const fetched = answer(['../shared/seed-data.js'], () => {
      window.DEFAULT_COURSES = { sci8: {} };
      return {};
    });
    const one = _loadSeedScript();
    expect(_loadSeedScript()).toBe(one); // a second start while it is on its way waits for the same fetch
    await one;
    expect(window.DEFAULT_COURSES).toEqual({ sci8: {} });
    await _loadSeedScript();
    expect(fetched).toEqual(['../shared/seed-data.js']);
  });
});

describe("Add Work's Word converter", () => {
  const CONVERTER = ['../shared/writing-paste-lines.ts', '../shared/writing-paste.ts', '../shared/word-writing.ts'];
  const wordFile = () => new File(['x'], 'essay.docx');

  it('fetches the three files in order, one after the other, and passes over one that fails', async () => {
    setFor('WordWriting', undefined);
    const order = [];
    const fetched = answer(CONVERTER, path => {
      order.push('start ' + path);
      if (path.endsWith('writing-paste.ts')) FAIL();
      if (path.endsWith('word-writing.ts')) {
        window.WordWriting = { isWordish: () => true, convert: () => Promise.resolve({ ok: false, reason: 'pages' }) };
      }
      order.push('end ' + path);
      return {};
    });
    const got = await AddWorkFiles.prepare([wordFile()], { word: true });
    expect(got.said).toBe('That is a Pages file. Export it from Pages as a Word file, then add it.');
    expect(fetched).toEqual(CONVERTER);
    expect(order).toEqual([
      'start ../shared/writing-paste-lines.ts',
      'end ../shared/writing-paste-lines.ts',
      'start ../shared/writing-paste.ts',
      'start ../shared/word-writing.ts',
      'end ../shared/word-writing.ts',
    ]);
  });

  it("says the reader couldn't load when the converter cannot be fetched, and the next file fetches it again", async () => {
    setFor('WordWriting', undefined);
    answer(CONVERTER, FAIL);
    const got = await AddWorkFiles.prepare([wordFile()], { word: true });
    expect(got.said).toBe("The Word file reader couldn't load. Check the connection and try again.");

    for (const path of CONVERTER) vi.doUnmock(path);
    vi.resetModules();
    const fetched = answer(CONVERTER, path => {
      if (path.endsWith('word-writing.ts')) {
        window.WordWriting = { isWordish: () => true, convert: () => Promise.resolve({ ok: false, reason: 'locked' }) };
      }
      return {};
    });
    const again = await AddWorkFiles.prepare([wordFile()], { word: true });
    expect(again.said).toBe('That Word file has a password. Save a copy without one, then add it.');
    expect(fetched).toEqual(CONVERTER);
  });
});

describe('the Word equations (word-writing.js, with writingMarks on)', () => {
  /* A file that starts as a zip does, so convert reaches the readers; the stand-in fflate then refuses it. */
  const zipFile = () => new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0])], 'essay.docx');

  it('fetches the equations with the readers, says no_reader when they fail, and fetches them again next time', async () => {
    setFor('WordEquations', undefined);
    setFor('WritingMarkRule', { on: () => true });
    setFor('mammoth', {});
    setFor('fflate', {
      unzipSync() {
        throw new Error('not a zip');
      },
    });
    const { WordWriting } = await import('../shared/word-writing.ts');
    const failed = answer(['../shared/word-equations.ts'], FAIL);
    await expect(WordWriting.convert(zipFile())).resolves.toEqual({ ok: false, reason: 'no_reader' });
    expect(failed).toEqual(['../shared/word-equations.ts']);

    vi.doUnmock('../shared/word-equations.ts');
    const fetched = answer(['../shared/word-equations.ts'], () => {
      window.WordEquations = {};
      return {};
    });
    const res = await WordWriting.convert(zipFile());
    expect(res.reason).not.toBe('no_reader');
    expect(fetched).toEqual(['../shared/word-equations.ts']);
  });
});
