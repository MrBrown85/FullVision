// @ts-check
/* demo-learning.js — Student page: Demo Mode's My Learning. Moved from s/app.js
   on 2026-12-06 with scripts/split/cut.mjs, as text, unchanged. s/app.js hands
   over what this file uses through configure(). It loads before app.js. */
export const StudentDemoLearning = (function () {
  'use strict';

  /* Handed over by s/app.js (configure). */
  let DEMO_TAGS: Record<string, { label: string; code: string; i_can: string[] }>;
  let demoCategoryId: (name: string) => string | null;
  function configure(h: {
    DEMO_TAGS?: Record<string, { label: string; code: string; i_can: string[] }>;
    demoCategoryId?: (name: string) => string | null;
  }) {
    if ('DEMO_TAGS' in h) DEMO_TAGS = h.DEMO_TAGS!;
    if ('demoCategoryId' in h) demoCategoryId = h.demoCategoryId!;
  }

  /* The Next Step sentences of the sample's competencies, as the class's
     comment bank holds them (learning.next_steps). */
  const DEMO_STEPS: Record<string, { Emerging: string; Developing: string; Proficient: string }> = {
    'demo-qp': {
      Emerging: 'write one question you could test with a simple experiment',
      Developing: 'say what you think will happen and why before you start',
      Proficient: 'change one thing at a time so your test is fair',
    },
    'demo-pc': {
      Emerging: 'list the steps of your test in order',
      Developing: 'check your steps would let someone else repeat your test',
      Proficient: 'plan how many times to repeat each trial',
    },
    'demo-pa': {
      Emerging: 'put your results in a table',
      Developing: 'look for a pattern in your table and name it',
      Proficient: 'explain what the pattern in your data shows',
    },
    'demo-com': {
      Emerging: 'label every part of your diagrams',
      Developing: 'use a diagram and words together to explain one idea',
      Proficient: 'explain your results to someone who was not there',
    },
    'demo-hum-evidence': {
      Emerging: 'name one source that backs up your idea',
      Developing: 'quote or point to the part of the source you mean',
      Proficient: 'explain how your evidence supports your point',
    },
  };

  function deviceZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Vancouver';
    } catch (e) {
      return 'America/Vancouver';
    }
  }

  /* What My Learning needs for a sample class (Batch E E9,
     my-learning-contract.md): the class's calculation settings, its
     categories, and its learning map, in get_class_bundle's own shapes,
     as the server sends them when Show My Learning is on. */
  function demoLearning(cls: StudentDemoClass, system: string) {
    const tagIds = [] as string[];
    cls.work.forEach(function (w) {
      (w.tag_ids || []).forEach(function (id: string) {
        if (DEMO_TAGS[id] && tagIds.indexOf(id) < 0) tagIds.push(id);
      });
    });
    const steps = {} as Record<string, { Emerging: string; Developing: string; Proficient: string }>;
    tagIds.forEach(function (id) {
      if (DEMO_STEPS[id]) steps['bank-' + id] = DEMO_STEPS[id];
    });
    return {
      course: {
        grading_system: system,
        calc_method: 'mostRecent',
        decay_weight: 0.65,
        recent_score_limit: null,
        grading_scale: null,
        category_weights: null,
        round_percent: true,
        level_order: 'desc',
        reporting_terms: [],
        // The device's own zone: the samples are dated from this device's today (isoDay), so the
        // page's today is the same day wherever the device is (a test runner on UTC included).
        timezone: deviceZone(),
        folders_count_as_one: false,
        courses_count_equally: false,
        grade_level: '8',
      },
      categories: (cls.categories || []).map(function (c, i: number) {
        return { id: demoCategoryId(c.name), name: c.name, weight: c.weight, display_order: i, calc_mode: 'points' };
      }),
      competency_groups: [],
      subjects: [
        {
          id: 'demo-subject-' + cls.course.id,
          name: cls.course.name,
          display_order: 0,
          sections: tagIds.map(function (id, i) {
            return {
              id: 'demo-sec-' + id,
              name: DEMO_TAGS[id].label,
              display_order: i,
              competency_group_id: null,
              tags: [
                {
                  id: id,
                  code: DEMO_TAGS[id].code,
                  label: DEMO_TAGS[id].label,
                  i_can_text: '',
                  i_can_statements: DEMO_TAGS[id].i_can,
                  bank_id: DEMO_STEPS[id] ? 'bank-' + id : null,
                  display_order: 0,
                },
              ],
            };
          }),
        },
      ],
      section_overrides: {},
      next_steps: steps,
      rubric_tags: {},
    };
  }

  return {
    configure: configure,
    demoLearning: demoLearning,
  };
})();

window.StudentDemoLearning = StudentDemoLearning; // bridge until the classic files that read it import it
