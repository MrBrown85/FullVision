/**
 * Mobile Speed Grader tests — teacher-mobile/tab-grade.js
 *
 * Tests assessment picker, student card rendering, score saving,
 * undo stack, status toggles, and performance safeguards.
 */

import './setup-mobile.js';

const CID = 'test';
const originals = {};

function mockDataLayer(overrides) {
  const defaults = {
    getStudents: () => [
      { id: 'stu1', firstName: 'Cece', lastName: 'Adams', preferred: '', pronouns: 'she/her', designations: [] },
      { id: 'stu2', firstName: 'Noor', lastName: 'Khan', preferred: 'Noor', pronouns: '', designations: [] },
      { id: 'stu3', firstName: 'Liam', lastName: 'Chen', preferred: '', pronouns: 'he/him', designations: [] },
    ],
    sortStudents: arr => arr,
    displayName: st => (st.preferred || st.firstName) + ' ' + st.lastName,
    getAssessments: () => [
      { id: 'a1', title: 'Science Fair Proposal', type: 'summative', date: '2025-03-20', tagIds: ['t1', 't2'] },
      { id: 'a2', title: 'Lab Quiz', type: 'formative', date: '2025-03-10', tagIds: ['t1'] },
    ],
    getScores: () => ({}),
    getAssignmentStatuses: () => ({}),
    getAssignmentStatus: () => null,
    setAssignmentStatus: () => {},
    saveScores: () => {},
    getTagById: (cid, tid) => ({ id: tid, label: tid === 't1' ? 'Questioning' : 'Evaluating', name: tid }),
    getSectionForTag: () => ({ color: '#2196F3' }),
    clearProfCache: () => {},
  };
  const mocks = { ...defaults, ...overrides };
  Object.keys(mocks).forEach(fn => {
    originals[fn] = globalThis[fn];
    globalThis[fn] = mocks[fn];
  });
}

function restoreDataLayer() {
  Object.keys(originals).forEach(fn => {
    if (originals[fn] !== undefined) globalThis[fn] = originals[fn];
  });
}

beforeEach(() => {
  clearProfCache();
  globalThis.COURSES = {
    test: { id: 'test', name: 'Test Course', calcMethod: 'mostRecent', decayWeight: 0.65 },
  };
});

afterEach(() => {
  restoreDataLayer();
});

/* ── renderPicker ───────────────────────────────────────────── */
describe('MGrade.renderPicker', () => {
  it('renders the Grade tab under the tabs’ top bar', () => {
    mockDataLayer({});
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('m-tabbar');
    expect(html).toContain('m-screen');
  });

  it('shows segmented control with Recent/All + Filter button (Ungraded moved into filter sheet)', () => {
    mockDataLayer({});
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('Recent');
    expect(html).toContain('All');
    expect(html).toContain('m-segmented');
    // Ungraded is no longer a segment; it's rolled into the filter sheet as
    // gradedStatus='has-ungraded'.
    expect(html).not.toContain('data-val="ungraded"');
    // Filter button with badge slot is rendered.
    expect(html).toContain('m-grade-filter-btn');
    expect(html).toContain('m-grade-filter-badge');
    expect(html).toContain('data-action="m-grade-filter-open"');
  });

  it('lists assessments sorted newest first', () => {
    mockDataLayer({});
    const html = MGrade.renderPicker(CID);
    // Science Fair Proposal (Mar 20) should appear before Lab Quiz (Mar 10)
    const propIdx = html.indexOf('Science Fair Proposal');
    const quizIdx = html.indexOf('Lab Quiz');
    expect(propIdx).toBeLessThan(quizIdx);
  });

  it('shows assessment type badges (S/F)', () => {
    // Badges show in a class with categories (Step 4 group 3 #30).
    mockDataLayer({ getCategories: () => [{ id: 'k1', name: 'Quizzes' }] });
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('m-type-summative');
    expect(html).toContain('m-type-formative');
  });

  it('shows a progress bar for what is graded, with no grey count beside it (Colin, Dec 6 2026)', () => {
    mockDataLayer({
      getScores: () => ({
        stu1: [{ assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' }],
      }),
    });
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('m-progress-bar');
    expect(html).toContain('33%');
    expect(html).not.toContain('graded</span>');
  });

  it('clamps progress percentage to 0-100', () => {
    mockDataLayer({
      getScores: () => ({
        stu1: [{ assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' }],
        stu2: [{ assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' }],
        stu3: [{ assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' }],
      }),
    });
    const html = MGrade.renderPicker(CID);
    // 3/3 = 100% — verify it doesn't exceed
    expect(html).toContain('width:100%');
  });

  // Step 4 group 3 #21: competencies, the desktop's word, not tags.
  it('shows the competency count per assessment', () => {
    mockDataLayer({});
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('2 competencies'); // a1 has 2 tagIds
    expect(html).toContain('1 competency'); // a2 has 1 tagId
    expect(html).not.toMatch(/\d tags?</);
  });

  it('shows empty state when no assessments', () => {
    mockDataLayer({ getAssessments: () => [] });
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('No Assessments');
  });
});

/* ── renderSwiper ───────────────────────────────────────────── */
describe('MGrade.renderSwiper', () => {
  it('draws the cards under a progress line: a segment for each card, none of them a button', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain('m-swiper');
    expect(html).toContain('id="m-grade-progress"');
    expect((html.match(/class="m-prog-seg/g) || []).length).toBe(3);
    expect(html).not.toMatch(/<button[^>]*m-prog-seg/);
    expect(html).not.toContain('m-thumb');
  });

  it('returns error when assessment not found', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'nonexistent');
    expect(html).toContain('Assessment not found');
  });

  it('creates one card per student', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    // Count swiper-card occurrences
    const count = (html.match(/m-swiper-card/g) || []).length;
    expect(count).toBe(3); // 3 students
  });

  it('names the first student in the top bar, and each card’s comment for its own student', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    // The bar's name is a button that opens the class list.
    expect(html).toMatch(/data-action="m-grade-roster"><span class="m-nav-title-text">Cece Adams<\/span>/);
    expect(html).toContain('Comment for Cece');
    expect(html).toContain('Comment for Noor');
    expect(html).toContain('Comment for Liam');
    // No avatar and no name on the cards themselves.
    expect(html).not.toContain('m-grade-avatar');
    expect(html).not.toContain('m-grade-student-header');
  });

  it('shows score buttons 1-4 for proficiency mode (0 is reached via toggle-off)', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    // Levels 1-4 are rendered as buttons; level 0 (No Evidence) is not a
    // distinct button — teachers reach it by tapping the active level to
    // toggle it off.
    expect(html).not.toContain('data-score="0"');
    expect(html).toContain('data-score="1"');
    expect(html).toContain('data-score="2"');
    expect(html).toContain('data-score="3"');
    expect(html).toContain('data-score="4"');
  });

  it('score buttons have radiogroup role for accessibility', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Level for');
  });

  it('marks active score button when student has existing score', () => {
    mockDataLayer({
      getScores: () => ({
        stu1: [{ assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' }],
      }),
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    // The button for score 3 on stu1/t1 should be active
    expect(html).toContain('m-score-active');
  });

  it('has ⋯ in the bar, and no status control on a card with a grade to give', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain('data-action="m-grade-more"');
    expect(html).not.toContain('data-action="m-grade-status"');
  });

  it('shows a status that is set as one chip on the card, which takes it off when tapped', () => {
    mockDataLayer({
      getAssignmentStatuses: () => ({ 'stu1:a1': 'NS' }),
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain(
      '<button type="button" class="m-grade-chip m-grade-chip-ns" data-action="m-grade-status" data-val="NS" data-sid="stu1" data-aid="a1" aria-label="Take Off Missing">Missing</button>',
    );
    expect((html.match(/class="m-grade-chip /g) || []).length).toBe(1);
  });

  it('shows tag labels with section color dots', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain('Questioning');
    expect(html).toContain('Evaluating');
    expect(html).toContain('m-score-tag-dot');
  });

  it('does NOT call getAssignmentStatuses per student (N+1 fix)', () => {
    let statusCalls = 0;
    mockDataLayer({
      getAssignmentStatuses: () => {
        statusCalls++;
        return {};
      },
    });
    MGrade.renderSwiper(CID, 'a1');
    // Should be called once (hoisted in renderSwiper), not per student
    expect(statusCalls).toBe(1);
  });

  it('shows IEP/MOD badges on student cards', () => {
    mockDataLayer({
      getStudents: () => [
        { id: 'stu1', firstName: 'Test', lastName: 'Student', preferred: '', pronouns: '', designations: ['G'] },
      ],
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain('m-badge-iep');
  });

  it('marks the first segment as the one on screen', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    expect((html.match(/is-current/g) || []).length).toBe(1);
    expect(html).toMatch(/m-prog-seg is-current/);
  });

  it('marks the segment of each graded student', () => {
    mockDataLayer({
      getScores: () => ({
        stu1: [{ assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' }],
      }),
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain('is-graded');
  });

  it('shows no count of students in the bar', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).not.toContain('1 of 3');
  });
});

/* ── Points mode ────────────────────────────────────────────── */
describe('Points mode variant', () => {
  // Per-assessment points scoring is live: assessment.scoreMode === 'points'
  // switches the phone grader to the points stepper. This is the only draw
  // test of that stepper. course.gradingSystem has no 'points' value (retired
  // 2026-04-21), so the course fixture uses 'both'.
  it('shows +/- stepper for points-based courses', () => {
    const originalGetPointsScore = globalThis.getPointsScore;
    globalThis.getPointsScore = () => 85;
    mockDataLayer({
      getStudents: () => [
        { id: 'stu1', firstName: 'Test', lastName: 'Student', preferred: '', pronouns: '', designations: [] },
      ],
      getAssessments: () => [
        {
          id: 'a1',
          title: 'Points Test',
          type: 'summative',
          date: '2025-03-20',
          tagIds: ['t1'],
          maxPoints: 100,
          scoreMode: 'points',
        },
      ],
      getAssignmentStatuses: () => ({}),
      getScores: () => ({}),
    });
    // Set COURSES after mockDataLayer to ensure it's not overwritten
    globalThis.COURSES = {
      test: { id: 'test', name: 'Test', calcMethod: 'mostRecent', gradingSystem: 'both' },
    };
    let html;
    try {
      html = MGrade.renderSwiper(CID, 'a1');
    } finally {
      globalThis.getPointsScore = originalGetPointsScore;
    }
    expect(html).toContain('/ 100');
    expect(html).toContain('85');
  });
});

/* ── setScore (auto-save + undo) ────────────────────────────── */
describe('MGrade.setScore', () => {
  it('saves score via upsertScore', () => {
    let store = {};
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 3);
    expect(store.stu1).toBeDefined();
    expect(store.stu1[0].score).toBe(3);
  });

  it('calls clearProfCache after scoring', () => {
    let cacheClearedCount = 0;
    mockDataLayer({
      getScores: () => ({}),
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    const origClear = globalThis.clearProfCache;
    globalThis.clearProfCache = () => {
      cacheClearedCount++;
    };
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 3);
    expect(cacheClearedCount).toBeGreaterThan(0);
    globalThis.clearProfCache = origClear;
  });

  it('replaces previous score for same assessment+tag', () => {
    let store = {
      stu1: [{ id: 'old1', assessmentId: 'a1', tagId: 't1', score: 2, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 4);
    // Should have exactly 1 score for this tag (replaced, not accumulated)
    const tagScores = store.stu1.filter(s => s.assessmentId === 'a1' && s.tagId === 't1');
    expect(tagScores).toHaveLength(1);
    expect(tagScores[0].score).toBe(4);
  });

  it('does NOT show a toast on routine save (button-fill + haptic is enough)', () => {
    const toastCalls = [];
    const origToast = window.MComponents.showToast;
    window.MComponents.showToast = (msg, opts) => toastCalls.push({ msg, opts });
    mockDataLayer({
      getScores: () => ({}),
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 3);
    window.MComponents.showToast = origToast;
    expect(toastCalls).toHaveLength(0);
  });

  it('clears on toggle-off without a toast', () => {
    const toastCalls = [];
    const origToast = window.MComponents.showToast;
    window.MComponents.showToast = (msg, opts) => toastCalls.push({ msg, opts });
    let store = {
      stu1: [{ id: 'old', assessmentId: 'a1', tagId: 't1', score: 2, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 2);
    window.MComponents.showToast = origToast;
    expect(toastCalls).toHaveLength(0);
  });

  it('tapping the already-active level clears the score (toggles off to 0)', () => {
    let store = {
      stu1: [{ id: 'old1', assessmentId: 'a1', tagId: 't1', score: 2, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    // Tap "2" again when current score is already 2 → cleared to 0.
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 2);
    const tagScores = store.stu1.filter(s => s.assessmentId === 'a1' && s.tagId === 't1');
    expect(tagScores).toHaveLength(1);
    expect(tagScores[0].score).toBe(0);
  });

  it('tapping a different level when one is active replaces, does NOT clear', () => {
    let store = {
      stu1: [{ id: 'old1', assessmentId: 'a1', tagId: 't1', score: 2, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 3);
    const tagScores = store.stu1.filter(s => s.assessmentId === 'a1' && s.tagId === 't1');
    expect(tagScores).toHaveLength(1);
    expect(tagScores[0].score).toBe(3);
  });

  it('tapping a cleared score (0) with a real level sets the level, does NOT toggle', () => {
    let store = {
      stu1: [{ id: 'old1', assessmentId: 'a1', tagId: 't1', score: 0, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 3);
    const tagScores = store.stu1.filter(s => s.assessmentId === 'a1' && s.tagId === 't1');
    expect(tagScores).toHaveLength(1);
    expect(tagScores[0].score).toBe(3);
  });

  it('preserves scores for other tags when scoring one tag', () => {
    let store = {
      stu1: [{ id: 'keep1', assessmentId: 'a1', tagId: 't2', score: 3, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 4);
    // t2 score should still be there
    const t2Scores = store.stu1.filter(s => s.tagId === 't2');
    expect(t2Scores).toHaveLength(1);
    expect(t2Scores[0].score).toBe(3);
  });
});

/* ── Undo stack ─────────────────────────────────────────────── */
describe('Undo stack', () => {
  it('undoLastScore restores previous score', () => {
    let savedScores = null;
    const originalScores = {
      stu1: [{ id: 'orig1', assessmentId: 'a1', tagId: 't1', score: 2, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => JSON.parse(JSON.stringify(originalScores)),
      saveScores: (cid, scores) => {
        savedScores = scores;
      },
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });

    // Score, then undo
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 4);
    MGrade.undoLastScore();

    // After undo, the original score should be restored
    const t1Scores = savedScores.stu1.filter(s => s.assessmentId === 'a1' && s.tagId === 't1');
    expect(t1Scores).toHaveLength(1);
    expect(t1Scores[0].score).toBe(2);
  });

  it('undo with empty stack does nothing', () => {
    // Should not throw
    expect(() => MGrade.undoLastScore()).not.toThrow();
  });

  it('undo stack is capped at 20 entries', () => {
    let saveCount = 0;
    mockDataLayer({
      getScores: () => ({}),
      saveScores: () => {
        saveCount++;
      },
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    // Score 25 times — each pushes to undo stack, but cap at 20
    for (let i = 0; i < 25; i++) {
      MGrade.setScore(CID, 'stu1', 'a1', 't1', i % 5);
    }
    saveCount = 0; // reset after scores
    // Undo all — only 20 should actually restore data (call saveScores)
    let actualUndos = 0;
    for (let i = 0; i < 25; i++) {
      const prevCount = saveCount;
      MGrade.undoLastScore();
      if (saveCount > prevCount) actualUndos++;
    }
    expect(actualUndos).toBeLessThanOrEqual(20);
  });
});

/* ── setStatus ──────────────────────────────────────────────── */
describe('MGrade.setStatus', () => {
  it('sets assignment status', () => {
    let setTo = null;
    mockDataLayer({
      getAssignmentStatus: () => null,
      setAssignmentStatus: (cid, sid, aid, status) => {
        setTo = status;
      },
    });
    MGrade.setStatus(CID, 'stu1', 'a1', 'NS');
    expect(setTo).toBe('NS');
  });

  it('toggles status off when same status clicked again', () => {
    let setTo = 'initial';
    mockDataLayer({
      getAssignmentStatus: () => 'NS',
      setAssignmentStatus: (cid, sid, aid, status) => {
        setTo = status;
      },
    });
    MGrade.setStatus(CID, 'stu1', 'a1', 'NS');
    expect(setTo).toBeNull(); // toggled off
  });

  it('NS on work that already has a score is set, and the score stays as it was', () => {
    let store = {
      stu1: [
        { id: 's1', assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' },
        { id: 's2', assessmentId: 'a1', tagId: 't2', score: 4, type: 'summative', date: '2025-03-20' },
        // Score on a different assessment — must NOT be touched.
        { id: 's3', assessmentId: 'a2', tagId: 't1', score: 2, type: 'summative', date: '2025-03-20' },
      ],
    };
    let statusSet = false;
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssignmentStatus: () => null,
      setAssignmentStatus: () => {
        statusSet = true;
      },
      getAssessments: () => [
        { id: 'a1', type: 'summative', date: '2025-03-20', tagIds: ['t1', 't2'] },
        { id: 'a2', type: 'summative', date: '2025-03-20', tagIds: ['t1'] },
      ],
    });
    MGrade.setStatus(CID, 'stu1', 'a1', 'NS');

    expect(statusSet).toBe(true);
    expect(store.stu1.map(s => s.score)).toEqual([3, 4, 2]);
  });

  it('NS leaves a points or Complete/Incomplete score alone (0 would be a real score)', () => {
    ['points', 'complete'].forEach(mode => {
      let store = {
        stu1: [{ id: 's1', assessmentId: 'a1', tagId: 't1', score: 7, type: 'summative', date: '2025-03-20' }],
      };
      let saved = 0;
      mockDataLayer({
        getScores: () => store,
        saveScores: () => {
          saved++;
        },
        getAssignmentStatus: () => null,
        setAssignmentStatus: () => {},
        getAssessments: () => [
          { id: 'a1', type: 'summative', date: '2025-03-20', tagIds: ['t1'], scoreMode: mode, maxPoints: 10 },
        ],
      });
      MGrade.setStatus(CID, 'stu1', 'a1', 'NS');
      expect(store.stu1[0].score).toBe(7);
      expect(saved).toBe(0);
      restoreDataLayer();
    });
  });

  it('EXC does NOT auto-zero (only NS has that semantic)', () => {
    let store = {
      stu1: [{ id: 's1', assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssignmentStatus: () => null,
      setAssignmentStatus: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20', tagIds: ['t1'] }],
    });
    MGrade.setStatus(CID, 'stu1', 'a1', 'EXC');
    expect(store.stu1[0].score).toBe(3); // preserved
  });

  it('renders m-card-status-disabled on the surface when initial status is NS or EXC', () => {
    mockDataLayer({
      getScores: () => ({}),
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20', tagIds: ['t1'] }],
      getAssignmentStatuses: () => ({
        stu1: 'NS', // no effect — keyed wrong; the real lookup is composite-key
        'stu1:a1': 'NS',
        'stu2:a1': 'EXC',
        'stu3:a1': 'LATE',
      }),
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    // Card for stu1 (NS) and stu2 (EXC) should have the disable class;
    // stu3 (LATE) should NOT — LATE doesn't disable grading.
    const stu1Idx = html.indexOf('m-swiper-card" data-sid="stu1"');
    const stu2Idx = html.indexOf('m-swiper-card" data-sid="stu2"');
    const stu3Idx = html.indexOf('m-swiper-card" data-sid="stu3"');
    const next = idx => html.slice(idx, idx + 600);
    expect(next(stu1Idx)).toContain('m-card-status-disabled');
    expect(next(stu2Idx)).toContain('m-card-status-disabled');
    expect(next(stu3Idx)).not.toContain('m-card-status-disabled');
  });

  it('clearing NS does NOT restore scores (destructive by design)', () => {
    // Student had a 3, teacher hit NS (which zeroed), now clears NS — score stays 0.
    let store = {
      stu1: [{ id: 's1', assessmentId: 'a1', tagId: 't1', score: 0, type: 'summative', date: '2025-03-20' }],
    };
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssignmentStatus: () => 'NS',
      setAssignmentStatus: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20', tagIds: ['t1'] }],
    });
    MGrade.setStatus(CID, 'stu1', 'a1', 'NS'); // toggle off
    expect(store.stu1[0].score).toBe(0); // still 0
  });
});

/* ── filterAssessments ──────────────────────────────────────── */
describe('MGrade.filterAssessments', () => {
  it('is a callable function', () => {
    expect(typeof MGrade.filterAssessments).toBe('function');
  });
});

/* ── Filter sheet: state + persistence + rendering ───────────── */
describe('MGrade filter sheet', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renderPicker hides the filter badge when no filters are persisted', () => {
    mockDataLayer({});
    const html = MGrade.renderPicker(CID);
    // Badge element is rendered but hidden; the hidden attribute is present
    // and the count slot is empty.
    const match = html.match(/<span class="m-grade-filter-badge"([^>]*)>([^<]*)<\/span>/);
    expect(match).not.toBeNull();
    expect(match[1]).toContain('hidden');
    expect(match[2].trim()).toBe('');
  });

  it('renderPicker surfaces the active filter count when filters are persisted', () => {
    localStorage.setItem(
      'gb-grade-filters-' + CID,
      JSON.stringify({ category: ['c1'], module: [], dateRange: '30d', gradedStatus: 'all' }),
    );
    mockDataLayer({});
    const html = MGrade.renderPicker(CID);
    const match = html.match(/<span class="m-grade-filter-badge"([^>]*)>([^<]*)<\/span>/);
    expect(match[1]).not.toContain('hidden');
    expect(match[2].trim()).toBe('2'); // category(1) + dateRange(1)
  });

  it('each tap in the filter sheet is kept at once (the filter that applies as you tap)', () => {
    mockDataLayer({});
    // Render first so _loadFilters picks up defaults
    MGrade.renderPicker(CID);
    // Seed a staged set via openFilterSheet (requires sheet DOM — stub
    // presentSheet so the HTML isn't actually mounted)
    const origPresent = window.MComponents.presentSheet;
    const origDismiss = window.MComponents.dismissSheet;
    window.MComponents.presentSheet = () => {};
    window.MComponents.dismissSheet = () => {};

    MGrade.openFilterSheet(CID);
    MGrade.onFilterTogglePill('category', 'c1');
    MGrade.onFilterSegChange('dateRange', '30d');

    const persisted = JSON.parse(localStorage.getItem('gb-grade-filters-' + CID));
    expect(persisted.category).toEqual(['c1']);
    expect(persisted.dateRange).toBe('30d');
    expect(persisted.gradedStatus).toBe('all');

    window.MComponents.presentSheet = origPresent;
    window.MComponents.dismissSheet = origDismiss;
  });

  it('clearFilterSheet wipes persisted filters back to defaults', () => {
    localStorage.setItem(
      'gb-grade-filters-' + CID,
      JSON.stringify({ category: ['c1'], module: ['m1'], dateRange: 'term', gradedStatus: 'has-ungraded' }),
    );
    mockDataLayer({});
    const origPresent = window.MComponents.presentSheet;
    const origDismiss = window.MComponents.dismissSheet;
    window.MComponents.presentSheet = () => {};
    window.MComponents.dismissSheet = () => {};

    MGrade.renderPicker(CID);
    MGrade.clearFilterSheet(CID);

    const persisted = JSON.parse(localStorage.getItem('gb-grade-filters-' + CID));
    expect(persisted).toEqual({ category: [], module: [], dateRange: 'all', gradedStatus: 'all' });

    window.MComponents.presentSheet = origPresent;
    window.MComponents.dismissSheet = origDismiss;
  });

  it('filter sheet HTML includes Status, Date and Category sections, hides Module when no modules', () => {
    mockDataLayer({
      getCategories: () => [{ id: 'c1', name: 'Labs' }],
      getModules: () => [],
    });
    const origPresent = window.MComponents.presentSheet;
    let capturedHtml = '';
    window.MComponents.presentSheet = html => {
      capturedHtml = html;
    };

    MGrade.renderPicker(CID);
    MGrade.openFilterSheet(CID);

    expect(capturedHtml).toContain('aria-label="Category"');
    expect(capturedHtml).toContain('aria-label="Date"');
    expect(capturedHtml).toContain('aria-label="Status"');
    expect(capturedHtml).toContain('Labs'); // the one category chip
    expect(capturedHtml).toContain('No Category');
    expect(capturedHtml).not.toContain('aria-label="Module"'); // Module section hidden
    expect(capturedHtml).toContain('data-action="m-grade-filter-done"');
    expect(capturedHtml).toContain('data-action="m-grade-filter-clear"');

    window.MComponents.presentSheet = origPresent;
  });

  it('filter sheet HTML includes Module section when course has modules', () => {
    mockDataLayer({
      getCategories: () => [],
      getModules: () => [{ id: 'm1', name: 'Unit 1' }],
    });
    const origPresent = window.MComponents.presentSheet;
    let capturedHtml = '';
    window.MComponents.presentSheet = html => {
      capturedHtml = html;
    };

    MGrade.renderPicker(CID);
    MGrade.openFilterSheet(CID);

    expect(capturedHtml).toContain('aria-label="Module"');
    expect(capturedHtml).toContain('Unit 1');

    window.MComponents.presentSheet = origPresent;
  });
});

/* ── setupSwiper ────────────────────────────────────────────── */
describe('MGrade.setupSwiper', () => {
  it('handles missing swiper element gracefully', () => {
    mockDataLayer({});
    // setupSwiper calls getElementById('m-swiper') which returns our stub
    // The stub has addEventListener, so this should work
    expect(() => MGrade.setupSwiper(CID, 'a1')).not.toThrow();
  });
});

/* ── jumpToStudent ──────────────────────────────────────────── */
describe('MGrade.jumpToStudent', () => {
  it('handles jump without error', () => {
    // jumpToStudent calls getElementById('m-swiper') which returns stub with scrollTo
    expect(() => MGrade.jumpToStudent(5)).not.toThrow();
  });
});

/* ── Assessment picker edge cases ───────────────────────────── */
describe('Assessment picker edge cases', () => {
  it('shows correct competency count pluralization (1 competency vs 3 competencies)', () => {
    mockDataLayer({
      getAssessments: () => [
        { id: 'a1', title: 'One Tag', type: 'summative', date: '2025-03-20', tagIds: ['t1'] },
        { id: 'a2', title: 'Multi Tags', type: 'summative', date: '2025-03-19', tagIds: ['t1', 't2', 't3'] },
      ],
    });
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('1 competency');
    expect(html).toContain('3 competencies');
  });

  it('shows an empty progress bar and no count for ungraded assessments', () => {
    mockDataLayer({
      getAssessments: () => [{ id: 'a1', title: 'Test', type: 'summative', date: '2025-03-20', tagIds: ['t1'] }],
      getScores: () => ({}),
    });
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('0%');
    expect(html).not.toContain('0/3 graded');
  });

  it('shows category badges for assessments', () => {
    mockDataLayer({ getCategories: () => [{ id: 'k1', name: 'Quizzes' }] });
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('No Category');
    expect(html).toContain('m-type-summative');
    expect(html).toContain('m-type-formative');
  });

  it('shows no No Category badge in a class with no categories', () => {
    mockDataLayer({ getCategories: () => [] });
    expect(MGrade.renderPicker(CID)).not.toContain('No Category');
  });

  it('shows dates in readable format', () => {
    mockDataLayer({
      getAssessments: () => [{ id: 'a1', title: 'Test', type: 'summative', date: '2025-03-20', tagIds: [] }],
    });
    const html = MGrade.renderPicker(CID);
    expect(html).toContain('Mar'); // month abbreviation present
    // Day may be 19 or 20 depending on timezone — just verify it's a number
    expect(html).toMatch(/Mar\s+\d{1,2}/);
  });
});

/* ── Swiper card edge cases ─────────────────────────────────── */
describe('Swiper card edge cases', () => {
  it('renders correct number of score buttons per tag', () => {
    mockDataLayer({
      getAssessments: () => [{ id: 'a1', title: 'Test', type: 'summative', date: '2025-03-20', tagIds: ['t1'] }],
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    // Each tag has 4 buttons (levels 1-4) per student. Level 0 (No Evidence)
    // is reached by toggling the active level off.
    const scoreButtons = html.match(/data-action="m-grade-score"/g) || [];
    // 3 students x 1 tag x 4 levels = 12 buttons
    expect(scoreButtons.length).toBe(12);
  });

  it('handles assessment with multiple tags', () => {
    mockDataLayer({
      getAssessments: () => [{ id: 'a1', title: 'Multi', type: 'summative', date: '2025-03-20', tagIds: ['t1', 't2'] }],
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    // 3 students x 2 tags x 4 levels = 24 buttons
    const scoreButtons = html.match(/data-action="m-grade-score"/g) || [];
    expect(scoreButtons.length).toBe(24);
  });

  it('keeps Late, Missing and Excused off the cards (they are under ⋯)', () => {
    mockDataLayer({});
    const html = MGrade.renderSwiper(CID, 'a1');
    const statusPills = html.match(/data-action="m-grade-status"/g) || [];
    expect(statusPills.length).toBe(0);
  });

  it('shows section color dot on tag labels', () => {
    mockDataLayer({
      getSectionForTag: () => ({ color: '#FF5722' }),
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    expect(html).toContain('#FF5722');
    expect(html).toContain('m-score-tag-dot');
  });

  it('handles missing tag gracefully', () => {
    mockDataLayer({
      getTagById: () => null,
      getAssessments: () => [
        { id: 'a1', title: 'Test', type: 'summative', date: '2025-03-20', tagIds: ['unknown-tag'] },
      ],
    });
    const html = MGrade.renderSwiper(CID, 'a1');
    // Should not crash — falls back to using tag ID as label
    expect(html).toContain('m-score-group');
  });
});

/* ── Score saving edge cases ────────────────────────────────── */
describe('Score save edge cases', () => {
  it('creates score with correct metadata fields', () => {
    let store = {};
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 4);
    const score = store.stu1[0];
    expect(score.score).toBe(4);
    expect(score.assessmentId).toBe('a1');
    expect(score.tagId).toBe('t1');
    expect(score.type).toBe('summative');
    expect(score.date).toBe('2025-03-20');
    expect(score.created).toBeTruthy(); // ISO timestamp
    expect(score.id).toBeDefined(); // auto-generated ID
  });

  it('uses assessment type for score entry', () => {
    let store = {};
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'formative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 2);
    expect(store.stu1[0].type).toBe('formative');
  });

  it('scoring zero is valid (No Evidence)', () => {
    let store = {};
    mockDataLayer({
      getScores: () => store,
      saveScores: () => {},
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 0);
    expect(store.stu1[0].score).toBe(0);
  });
});

/* ── Multiple undo operations ───────────────────────────────── */
describe('Multiple undo operations', () => {
  it('scoring different students independently', () => {
    let store = {};
    mockDataLayer({
      getScores: () => store,
      saveScores: (cid, scores) => {
        store = scores;
      },
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 3);
    MGrade.setScore(CID, 'stu2', 'a1', 't1', 4);
    expect(store.stu1[0].score).toBe(3);
    expect(store.stu2[0].score).toBe(4);
  });

  it('scoring different tags on same student independently', () => {
    let store = {};
    mockDataLayer({
      getScores: () => store,
      saveScores: (cid, scores) => {
        store = scores;
      },
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 2);
    MGrade.setScore(CID, 'stu1', 'a1', 't2', 4);
    const t1 = store.stu1.filter(s => s.tagId === 't1');
    const t2 = store.stu1.filter(s => s.tagId === 't2');
    expect(t1[0].score).toBe(2);
    expect(t2[0].score).toBe(4);
  });

  it('handles sequential score → undo → score → undo', () => {
    let store = {};
    mockDataLayer({
      getScores: () => store,
      saveScores: (cid, scores) => {
        store = scores;
      },
      getAssessments: () => [{ id: 'a1', type: 'summative', date: '2025-03-20' }],
    });
    // Score 3, then undo, then score 4, then undo
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 3);
    MGrade.undoLastScore(); // back to empty
    MGrade.setScore(CID, 'stu1', 'a1', 't1', 4);
    expect(store.stu1[0].score).toBe(4);
    MGrade.undoLastScore(); // back to empty again
    const remaining = (store.stu1 || []).filter(s => s.assessmentId === 'a1' && s.tagId === 't1');
    expect(remaining).toHaveLength(0);
  });
});

/* ── studentCardIndex (Grade on a student page) ─────────────── */
describe('MGrade.studentCardIndex', () => {
  const groupWork = {
    id: 'a1',
    title: 'Science Fair Proposal',
    date: '2025-03-20',
    tagIds: ['t1'],
    collaboration: 'group',
    groups: [['stu2', 'stu3']],
  };

  it('is the roster place on individual work', () => {
    mockDataLayer({});
    expect(MGrade.studentCardIndex(CID, 'a1', 'stu2')).toBe(1);
  });

  it("is the student's group card on group work, and their own card after the groups when in none", () => {
    mockDataLayer({ getAssessments: () => [groupWork] });
    // Cards: the group (stu2, stu3), then stu1, who is in no group.
    expect(MGrade.studentCardIndex(CID, 'a1', 'stu3')).toBe(0);
    expect(MGrade.studentCardIndex(CID, 'a1', 'stu2')).toBe(0);
    expect(MGrade.studentCardIndex(CID, 'a1', 'stu1')).toBe(1);
  });

  it('is the own card of a member graded separately', () => {
    mockDataLayer({ getAssessments: () => [{ ...groupWork, gradedSeparately: ['stu3'] }] });
    expect(MGrade.studentCardIndex(CID, 'a1', 'stu3')).toBe(1);
  });
});
