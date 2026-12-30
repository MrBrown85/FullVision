/**
 * What a competency's levels mean in words: the teacher's own wording and how it is saved, else the curriculum bank's, else
 * the BC scale's (shared/competency-wording.ts, shared/data-rubrics.ts), and the level itself the same before and after a
 * reload (shared/calc.ts). One describe block per former file, named after it.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('competency-bucket-reload', () => {
  /**
   * A competency level is the same before and after a reload (2026-11-01
   * math audit). Work outside a category counts toward a competency only when
   * it has no categorized evidence. That was read from the assessment's type,
   * but the server loads uncategorized work as formative while work just made
   * on this device was created summative, so in a class with no categories a
   * new quiz outweighed everything until the page was reloaded.
   */

  const CID = 'bucket-reload';
  const TERMS = [];

  function seed(o) {
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency', gradeLevel: '8' };
    _cache.learningMaps[CID] = {
      subjects: [],
      sections: [{ id: 'sa', name: 'A', tags: [{ id: 't1' }] }],
      _customized: true,
      _version: 1,
    };
    _cache.categories[CID] = o.categories || [];
    _cache.assessments[CID] = o.assessments;
    _cache.scores[CID] = o.scores;
    _cache.statuses[CID] = {};
    _cache.rubrics[CID] = [];
    _cache.overrides[CID] = {};
    _cache.courseConfigs[CID] = Object.assign({ reportingTerms: TERMS }, o.config);
    clearProfCache();
  }

  describe('a competency level is the same before and after a reload', () => {
    afterEach(() => delete COURSES[CID]);

    /* A class with no categories. Assessments loaded from the server have no
     category, so they load as formative; one the teacher has just made on
     this device was created summative. */
    it('counts work made on this device the way it will count once reloaded', () => {
      const loaded = id => ({ id, title: id, date: '2026-09-0' + id.slice(1), tagIds: ['t1'], type: 'formative' });
      const made = { id: 'a3', title: 'New Quiz', date: '2026-09-09', tagIds: ['t1'], type: 'summative' };
      const scores = {
        s1: [
          { assessmentId: 'a1', tagId: 't1', score: 2, date: '2026-09-01' },
          { assessmentId: 'a2', tagId: 't1', score: 2, date: '2026-09-02' },
          { assessmentId: 'a3', tagId: 't1', score: 4, date: '2026-09-09' },
        ],
      };
      seed({ assessments: [loaded('a1'), loaded('a2'), made], scores, config: { calcMethod: 'average' } });
      const onThisDevice = getTagProficiency(CID, 's1', 't1');
      seed({
        assessments: [loaded('a1'), loaded('a2'), { ...made, type: 'formative' }],
        scores,
        config: { calcMethod: 'average' },
      });
      const afterReload = getTagProficiency(CID, 's1', 't1');
      expect(afterReload).toBeCloseTo(8 / 3, 9);
      expect(onThisDevice).toBe(afterReload);
    });
  });

  describe('the growth line and the level read work the same way', () => {
    afterEach(() => delete COURSES[CID]);

    it('ends at the level when categorized work was scored as formative', () => {
      seed({
        categories: [{ id: 'k1', name: 'Labs', weight: 100 }],
        assessments: [
          { id: 'a1', title: 'Lab 1', date: '2026-09-01', tagIds: ['t1'], categoryId: 'k1', type: 'formative' },
          { id: 'a2', title: 'Lab 2', date: '2026-09-08', tagIds: ['t1'], categoryId: 'k1', type: 'summative' },
        ],
        scores: {
          s1: [
            { assessmentId: 'a1', tagId: 't1', score: 2, date: '2026-09-01', type: 'formative' },
            { assessmentId: 'a2', tagId: 't1', score: 4, date: '2026-09-08', type: 'summative' },
          ],
        },
        config: { calcMethod: 'average' },
      });
      const line = getSectionGrowthData(CID, 's1', 'sa');
      expect(getSectionProficiency(CID, 's1', 'sa')).toBe(3);
      expect(line[line.length - 1].prof).toBe(3);
    });
  });
});

describe('competency-descriptors', () => {
  /**
   * A teacher's own wording for a competency's rubric levels
   * (shared/data.ts, migrations/20261018_competency_descriptor.sql): kept per
   * teacher, offline-first, written through the outbox, never overwritten by
   * an older server copy while a save is still queued.
   */

  describe('competency descriptors', () => {
    const saved = {};
    beforeEach(() => {
      localStorage.clear();
      _competencyDescriptors = null;
      _competencyDescriptorsLoad = null;
      _useSupabase = false;
      saved.writeRpc = globalThis._writeRpc;
      saved.rpcOrNoop = globalThis._rpcOrNoop;
      saved.getSupabase = globalThis.getSupabase;
    });
    afterEach(() => {
      globalThis._writeRpc = saved.writeRpc;
      globalThis._rpcOrNoop = saved.rpcOrNoop;
      globalThis.getSupabase = saved.getSupabase;
      _useSupabase = false;
    });

    it('keeps wording on this device when not signed in, and forgets an emptied level', async () => {
      await saveCompetencyDescriptors([
        { key: 'k1', level: 4, text: '  Mine  ' },
        { key: 'k1', level: 3, text: 'Also mine' },
        { key: '', level: 2, text: 'no key: ignored' },
        { key: 'k1', level: 7, text: 'bad level: ignored' },
      ]);
      expect(getCompetencyDescriptor('k1')).toEqual({ 4: 'Mine', 3: 'Also mine' });
      _competencyDescriptors = null; // a reload reads localStorage
      expect(getCompetencyDescriptor('k1')).toEqual({ 4: 'Mine', 3: 'Also mine' });
      await saveCompetencyDescriptors([{ key: 'k1', level: 4, text: '' }]);
      expect(getCompetencyDescriptor('k1')).toEqual({ 3: 'Also mine' });
      await saveCompetencyDescriptors([{ key: 'k1', level: 3, text: '' }]);
      expect(getCompetencyDescriptor('k1')).toBe(null);
    });

    it('sends only real changes when signed in', async () => {
      _useSupabase = true;
      const calls = [];
      globalThis._writeRpc = (name, params) => {
        calls.push([name, params]);
        return Promise.resolve({ data: 1, error: null });
      };
      await saveCompetencyDescriptors([{ key: 'k1', level: 4, text: 'Mine' }]);
      await saveCompetencyDescriptors([{ key: 'k1', level: 4, text: 'Mine' }]); // no change
      expect(calls).toEqual([['save_competency_descriptors', { p_entries: [{ key: 'k1', level: 4, text: 'Mine' }] }]]);
    });

    it('loads the server copy once, keeping a save that is still queued', async () => {
      _useSupabase = true;
      globalThis.getSupabase = () => ({});
      let reads = 0;
      globalThis._rpcOrNoop = name => {
        reads++;
        expect(name).toBe('list_competency_descriptors');
        return Promise.resolve({
          data: [
            { competency_key: 'k1', level: 4, text: 'Old server text' },
            { competency_key: 'k2', level: 1, text: 'Server only' },
          ],
          error: null,
        });
      };
      localStorage.setItem(
        'fv-sync-queue-v1',
        JSON.stringify({
          entries: [
            {
              endpoint: 'save_competency_descriptors',
              payload: { p_entries: [{ key: 'k1', level: 4, text: 'Newer, not sent yet' }] },
            },
          ],
        }),
      );
      const bank = await loadCompetencyDescriptors();
      await loadCompetencyDescriptors();
      expect(reads).toBe(1);
      expect(bank).toEqual({ k1: { 4: 'Newer, not sent yet' }, k2: { 1: 'Server only' } });
      expect(JSON.parse(localStorage.getItem('gb-competency-descriptors'))).toEqual(bank);
    });

    it('keeps the stored copy and retries later when the load fails', async () => {
      _useSupabase = true;
      globalThis.getSupabase = () => ({});
      localStorage.setItem('gb-competency-descriptors', JSON.stringify({ k1: { 2: 'Stored' } }));
      globalThis._rpcOrNoop = () => Promise.resolve({ data: null, error: { message: 'offline' } });
      expect(await loadCompetencyDescriptors()).toEqual({ k1: { 2: 'Stored' } });
      expect(_competencyDescriptorsLoad).toBe(null);
    });
  });
});

describe('competency-wording', () => {
  /**
   * A competency level's three lines for the hovers (Nov 2 mockup): the level
   * and its descriptor by the printed rubric's rule (the teacher's own, else
   * the bank's, else the BC general wording), what Proficient means as the I
   * Can statements, and the bank cluster's next step below Extending.
   */

  const BANK = {
    ids: { 'bc.sci8.cc.14': 0 },
    levels: [
      [
        'The student is beginning to find patterns and connections in data.',
        'The student finds patterns and connections in data with growing consistency.',
        'The student consistently finds patterns and connections in data.',
        'The student finds patterns and connections in data with depth and complexity.',
      ],
    ],
  };
  const tag = (over = {}) =>
    Object.assign(
      {
        id: 'IP',
        label: 'Identify Patterns',
        bank_id: 'bc.sci8.cc.14',
        i_can_statements: ['I can find patterns in data', ' ', 'I can find connections in data'],
      },
      over,
    );
  // The BC scale's own words, as the printed rubric had them (recorded from the old computer app, Dec 29, 2026).
  const GENERAL = {
    1: 'The student demonstrates an initial understanding of the concepts and competencies relevant to the expected learning.',
    2: 'The student demonstrates a partial understanding of the concepts and competencies relevant to the expected learning.',
    3: 'The student demonstrates a complete understanding of the concepts and competencies relevant to the expected learning.',
    4: 'The student demonstrates a sophisticated understanding of the concepts and competencies relevant to the expected learning.',
  };
  const step = lv => {
    const b = window.BANK_COMMENT;
    return b.clusters[b.ids['bc.sci8.cc.14']][lv + 1];
  };

  describe('CompetencyWording', () => {
    afterEach(() => {
      delete window.BANK_PROFICIENCY;
      localStorage.removeItem('gb-competency-descriptors');
      _competencyDescriptors = null;
    });

    it('gives the bank’s descriptor as the level’s name, the I Can statements and the next step', () => {
      window.BANK_PROFICIENCY = BANK;
      const l = CompetencyWording.lines(tag(), 2);
      expect(l.word).toBe('Developing');
      expect(l.descriptor).toBe('Finds patterns and connections in data with growing consistency.');
      expect(l.iCans).toEqual(['I can find patterns in data', 'I can find connections in data']);
      expect(l.next.toLowerCase()).toBe(step(2).toLowerCase() + '.');
      expect(l.ready).toBe(true);
      const html = CompetencyWording.html(l);
      expect(html).toContain('<b>Developing:</b> Finds patterns');
      expect(html).toContain('<b>Proficient means:</b> I can find patterns in data · I can find connections in data');
      expect(html).toContain('<b>Next step:</b> ');
    });

    it('has no next step at Extending', () => {
      window.BANK_PROFICIENCY = BANK;
      expect(CompetencyWording.lines(tag(), 4).next).toBe('');
      expect(CompetencyWording.html(CompetencyWording.lines(tag(), 4))).not.toContain('Next step');
    });

    it('uses the general wording, not ready, until the bank’s wording loads', () => {
      const l = CompetencyWording.lines(tag(), 3);
      expect(l.ready).toBe(false);
      expect(l.descriptor).toBe(
        'Demonstrates a complete understanding of the concepts and competencies relevant to the expected learning.',
      );
    });

    it('lets the teacher’s own wording win, as the printed rubric does', () => {
      window.BANK_PROFICIENCY = BANK;
      const t = tag();
      localStorage.setItem(
        'gb-competency-descriptors',
        JSON.stringify({ [RubricDraft.competencyKey(t)]: { 3: 'finds a trend and names the outlier' } }),
      );
      _competencyDescriptors = null;
      expect(CompetencyWording.lines(t, 3).descriptor).toBe('Finds a trend and names the outlier.');
    });

    it('a competency with no bank id has no next step and is ready at once', () => {
      const l = CompetencyWording.lines(tag({ bank_id: undefined }), 2);
      expect(l.next).toBe('');
      expect(l.ready).toBe(true);
      expect(l.descriptor).toBeTruthy();
    });

    it('escapes its text', () => {
      const l = CompetencyWording.lines(tag({ bank_id: undefined, i_can_statements: ['I can <b>bold</b>'] }), 1);
      expect(CompetencyWording.html(l)).toContain('I can &lt;b&gt;bold&lt;/b&gt;');
    });

    it('reads the bank’s next steps as CommentBank does, and the general wording as print does', () => {
      const b = window.BANK_COMMENT;
      Object.keys(b.ids)
        .slice(0, 400)
        .forEach(id => {
          const e = CommentBank.bankEntry(id);
          [1, 2, 3].forEach(lv => {
            const want = e.steps[['Emerging', 'Developing', 'Proficient'][lv - 1]];
            const got = CompetencyWording.nextStep({ bank_id: id }, lv);
            expect(got.toLowerCase().replace(/\.$/, ''), id + ' ' + lv).toBe(
              String(want).toLowerCase().replace(/\.$/, ''),
            );
          });
        });
      expect(CompetencyWording.GENERAL).toEqual(GENERAL);
    });

    it('gives a level the words the printed rubric has: the bank’s, in full', () => {
      window.BANK_PROFICIENCY = BANK;
      [1, 2, 3, 4].forEach(lv => {
        expect(CompetencyWording.levelWording(tag(), lv)).toEqual({ text: BANK.levels[0][lv - 1], ready: true });
      });
    });
  });
});
