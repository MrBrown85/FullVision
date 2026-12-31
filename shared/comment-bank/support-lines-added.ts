/* The support lines added to the first list (./support-lines.ts), in the order they are offered. */

export const ADDED_SUPPORT_LINES: CbSupportDef[] = [
  // Grown 2026-11-01: more lines in the plan's "In class, I will…" shape,
  // for any class and for each kind. Each is used exactly as written once
  // ticked, so every one passes the lint (tests/comment-bank-lint.test.js).
  {
    id: 'sl-help',
    text: 'In class, I will ask the student each week what help is needed.',
    fits: ['feedback', 'part', 'completes'],
  },
  {
    id: 'sl-week-plan',
    text: 'In class, I will plan the coming week with the student at its start.',
    fits: ['completes', 'ready'],
  },
  {
    id: 'sl-start',
    text: 'In class, I will help the student begin each task in the first five minutes.',
    fits: ['ready'],
  },
  {
    id: 'sl-feedback-talk',
    text: 'In class, I will talk with the student about feedback before the next piece.',
    fits: ['feedback', 'revising', 'testing', 'reflecting'],
  },
  {
    id: 'sl-one-question',
    text: 'In class, I will ask the student one question in each discussion.',
    fits: ['part', 'speaking'],
  },
  {
    id: 'sl-group-role',
    text: 'In class, I will give the student a clear role in each group task.',
    fits: ['others', 'leading'],
  },
  {
    id: 'sl-phones',
    text: 'In class, I will expect phones to be away at the start of each lesson.',
    fits: ['devices'],
  },
  {
    id: 'sl-missing-plan',
    text: 'In class, I will make a plan with the student for each piece labelled Missing.',
    fits: ['completes'],
  },
  {
    id: 'sl-finish-time',
    text: 'In class, I will give time each week to finish work that is in progress.',
    fits: ['completes'],
  },
  {
    id: 'sl-example',
    text: 'In class, I will show an example of finished work before each assignment.',
    fits: ['ready', 'completes'],
  },
  {
    id: 'sl-monthly-goal',
    text: 'In class, I will set one goal with the student each month and review it together.',
    fits: ['feedback', 'completes', 'ready'],
  },
  {
    id: 'sl-paragraph-feedback',
    families: ['socials'],
    text: 'In class, I will give feedback on one paragraph each week before the final copy.',
    fits: ['cause', 'continuity', 'ethical', 'significance'],
  },
  {
    id: 'sl-name-source',
    families: ['socials'],
    text: 'In class, I will ask the student to name the source behind each claim.',
    fits: ['evidence', 'inquiry'],
  },
  {
    id: 'sl-two-sources',
    families: ['socials'],
    text: 'In class, I will give two sources for each question and ask how they differ.',
    fits: ['perspective', 'evidence'],
  },
  {
    id: 'sl-read-draft',
    families: ['ela'],
    text: 'In class, I will read one paragraph of the draft with the student each week.',
    fits: ['writing', 'revising', 'conventions'],
  },
  {
    id: 'sl-text-question',
    families: ['ela'],
    text: 'In class, I will ask the student one question about what the class read in each discussion.',
    fits: ['reading', 'thinking', 'speaking'],
  },
  {
    id: 'sl-source-list',
    families: ['ela'],
    text: 'In class, I will give a short list of sources to start each research task.',
    fits: ['information'],
  },
  {
    id: 'sl-predict',
    families: ['science'],
    text: 'In class, I will ask the student to predict the result before each experiment.',
    fits: ['questioning', 'planning'],
  },
  {
    id: 'sl-graph-feedback',
    families: ['science'],
    text: 'In class, I will give feedback on each graph before the write-up is marked.',
    fits: ['processing', 'communicating'],
  },
  {
    id: 'sl-everyday',
    families: ['science'],
    text: 'In class, I will ask the student to explain one everyday example of each idea.',
    fits: ['applying', 'evaluating'],
  },
  {
    id: 'sl-worked-example',
    families: ['math'],
    text: 'In class, I will give a worked example to keep for each type of problem.',
    fits: ['solving', 'communicating'],
  },
  {
    id: 'sl-explain-aloud',
    families: ['math'],
    text: 'In class, I will ask the student to explain one solution aloud each week.',
    fits: ['reasoning', 'communicating'],
  },
  {
    id: 'sl-practice-set',
    families: ['math'],
    text: 'In class, I will give a short set of practice problems with answers for each unit.',
    fits: ['solving', 'connecting'],
  },
  {
    id: 'sl-choice-note',
    families: ['arts'],
    text: 'In class, I will ask the student to write a short note about one choice in each piece.',
    fits: ['reflecting', 'communicating'],
  },
  {
    id: 'sl-two-ideas',
    families: ['arts'],
    text: 'In class, I will give time to try two ideas before the student chooses one.',
    fits: ['creating', 'connecting'],
  },
  {
    id: 'sl-technique',
    families: ['arts'],
    text: 'In class, I will give one technique to practise each week and check it with the student.',
    fits: ['technique'],
  },
  {
    id: 'sl-fitness-goal',
    families: ['pe'],
    text: 'In class, I will set a fitness goal with the student and check it each month.',
    fits: ['fitness', 'wellbeing'],
  },
  {
    id: 'sl-warm-up',
    families: ['pe'],
    text: 'In class, I will give the student a turn leading one warm-up each unit.',
    fits: ['leading', 'part'],
  },
  {
    id: 'sl-safety',
    families: ['pe'],
    text: 'In class, I will review the safety rules with the student before each new activity.',
    fits: ['safety'],
  },
  {
    id: 'sl-test-record',
    families: ['adst'],
    text: 'In class, I will ask the student to test each project and record what changed.',
    fits: ['testing', 'making', 'sharing'],
  },
  {
    id: 'sl-sketch-check',
    families: ['adst'],
    text: 'In class, I will check the sketch and measurements before any cutting or building starts.',
    fits: ['designing', 'tools'],
  },
  {
    id: 'sl-tool-safe',
    families: ['adst'],
    text: 'In class, I will ask the student to show one tool being used safely each week.',
    fits: ['tools', 'making'],
  },
  {
    id: 'sl-goal-step',
    families: ['career'],
    text: 'In class, I will ask the student to write one step toward a goal each week.',
    fits: ['planning', 'self'],
  },
  {
    id: 'sl-research-time',
    families: ['career'],
    text: 'In class, I will give time each week to research one career.',
    fits: ['exploring'],
  },
  {
    id: 'sl-reflect',
    families: ['career'],
    text: 'In class, I will ask the student to reflect on one experience each month.',
    fits: ['connecting', 'self'],
  },
  // Adapted 2026-11-01 from the school's comment bank (`src` "GHS <code>";
  // docs/comment-bank-school-codes.md): the codes no gradebook fact can
  // select, rewritten as what the teacher will do in class.
  {
    id: 'sl-ghs-ask',
    text: 'In class, I will ask the student each week whether any part of the lesson is unclear.',
    fits: ['feedback', 'part'],
    src: 'GHS 36, 420, 446',
  },
  {
    id: 'sl-ghs-clear',
    text: 'In class, I will ask the student during work periods whether the task is clear.',
    fits: ['ready', 'feedback'],
    src: 'GHS Humanities',
  },
  {
    id: 'sl-ghs-detail',
    families: ['socials', 'ela'],
    text: 'In class, I will check the level of detail in the student’s work during each work period.',
    fits: ['evidence', 'significance', 'writing', 'thinking', 'reading'],
    src: 'GHS Humanities',
  },
  {
    id: 'sl-ghs-draft',
    families: ['socials', 'ela'],
    text: 'In class, I will look at the student’s draft during work periods before the final copy is due.',
    fits: ['revising', 'writing', 'conventions', 'evidence', 'cause', 'continuity'],
    src: 'GHS Humanities',
  },
  {
    id: 'sl-ghs-aloud',
    families: ['socials', 'ela'],
    text: 'In class, I will ask the student to explain an idea aloud before writing it.',
    fits: ['writing', 'thinking', 'reading', 'evidence', 'significance', 'perspective'],
    src: 'GHS Humanities',
  },
  {
    id: 'sl-ghs-full-sentences',
    families: ['science'],
    text: 'In class, I will expect full-sentence answers and mark where more detail is needed.',
    fits: ['communicating', 'evaluating'],
    src: 'GHS 527',
  },
  {
    id: 'sl-ghs-process',
    families: ['math'],
    text: 'In class, I will ask the student to show the process for one problem each day.',
    fits: ['communicating', 'reasoning'],
    src: 'GHS 611',
  },
  {
    id: 'sl-ghs-demo',
    families: ['adst', 'arts', 'science'],
    text: 'In class, I will repeat each demonstration for the student before the practical work starts.',
    fits: ['making', 'tools', 'technique', 'planning'],
    src: 'GHS 184, 188, 401',
  },
  {
    id: 'sl-ghs-rehearse',
    families: ['arts'],
    text: 'In class, I will give time to practise the hardest part of a piece.',
    fits: ['technique', 'creating'],
    src: 'GHS 238, 475',
  },
  // Second languages (round three, lane I, Nov 1): lines in the same
  // shape for a French, Spanish, Punjabi, Japanese or ASL class. Each
  // says "the language" and "use the language", so it holds for a
  // signed language as for a spoken one.
  {
    id: 'sl-lang-turn',
    families: ['languages'],
    text: 'In class, I will give the student a turn to use the language with a partner each lesson.',
    fits: ['speaking', 'communicating', 'part'],
  },
  {
    id: 'sl-lang-words',
    families: ['languages'],
    text: 'In class, I will review the new words from each unit with the student each week.',
    fits: ['vocabulary'],
  },
  {
    id: 'sl-lang-message',
    families: ['languages'],
    text: 'In class, I will play or show a short message in the language and check its main idea.',
    fits: ['listening', 'understanding'],
  },
  {
    id: 'sl-lang-text',
    families: ['languages'],
    text: 'In class, I will read a short text in the language with the student and ask what it is about.',
    fits: ['reading', 'understanding'],
  },
  {
    id: 'sl-lang-paragraph',
    families: ['languages'],
    text: 'In class, I will look at one paragraph in the language with the student before the final copy.',
    fits: ['writing', 'grammar'],
  },
  {
    id: 'sl-lang-form',
    families: ['languages'],
    text: 'In class, I will give one verb form or marker to practise each week and check it with the student.',
    fits: ['grammar'],
  },
  {
    id: 'sl-lang-guess',
    families: ['languages'],
    text: 'In class, I will model how to guess an unknown word from the words around it.',
    fits: ['understanding', 'vocabulary'],
  },
  {
    id: 'sl-lang-gesture',
    families: ['languages'],
    text: 'In class, I will model another word or a gesture to use when a word in the language is missing.',
    fits: ['communicating', 'speaking'],
  },
  {
    id: 'sl-lang-custom',
    families: ['languages'],
    text: 'In class, I will give time each unit to explore one custom from a community that uses the language.',
    fits: ['culture'],
  },
  {
    id: 'sl-lang-partner',
    families: ['languages'],
    text: 'In class, I will pair the student with a partner for practice in the language.',
    fits: ['speaking', 'listening', 'communicating', 'others'],
  },
  {
    id: 'sl-lang-question',
    families: ['languages'],
    text: 'In class, I will ask the student one question in the language in each lesson.',
    fits: ['speaking', 'listening', 'part'],
  },
  {
    id: 'sl-lang-feedback',
    families: ['languages'],
    text: 'In class, I will give feedback on each piece in the language before the next one is due.',
    fits: ['writing', 'grammar', 'feedback'],
  },
];
