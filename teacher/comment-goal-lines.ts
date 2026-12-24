// @ts-check
/* Lines for a student assessed on language goals (reporting_basis
   'language_goals'): FullVision has no language-proficiency facts, so
   no rule selects one. The teacher ticks the lines used in a class and
   picks one per student from the Language Goals row; the comment leaves
   the sentence out until one is picked. Each says what the student can
   do in English and one next step, never the designation (the fixed
   Statement says that). Templates: {He} and both verb forms, filled by
   the realiser like a bank sentence. Adapted 2026-11-01 from the
   school's ELL comment sheet (`src` "GHS <code>";
   docs/comment-bank-school-codes.md). */
export const LANGUAGE_GOAL_LINES: CbGoalDef[] = [
  {
    id: 'lg-discussions',
    text: '{He} can follow class discussions in English and join small-group talk; the next step is one idea in whole-class talk.',
    src: 'GHS 303, 304',
  },
  {
    id: 'lg-speaks',
    text: '{He} can say new words in English after hearing them; the next step is using them in a sentence.',
    src: 'GHS 302',
  },
  {
    id: 'lg-instructions',
    text: '{He} can follow spoken instructions in English; the next step is requesting a repeat when one step is unclear.',
    src: 'GHS 309',
  },
  {
    id: 'lg-one-step',
    text: '{He} can follow spoken instructions in English one step at a time; the next step is two steps given together.',
    src: 'GHS 308',
  },
  {
    id: 'lg-vocabulary',
    text: '{He} can use new words from class in {his} writing; the next step is reviewing the new words each week.',
    src: 'GHS 310',
  },
  {
    id: 'lg-reads-aloud',
    text: '{He} can read a text aloud in English; the next step is answering a question about what it says.',
    src: 'GHS 311',
  },
  {
    id: 'lg-in-time',
    text: '{He} can complete assignments in English in the time given; the next step is adding more detail to {his} answers.',
    src: 'GHS 313',
  },
  {
    id: 'lg-extra-time',
    text: '{He} can complete assignments in English; the next step is finishing one in the time given.',
    src: 'GHS 314',
  },
  {
    id: 'lg-with-support',
    text: '{He} can complete assignments in English after asking one question; the next step is completing one without asking.',
    src: 'GHS 312',
  },
  {
    id: 'lg-writing',
    text: '{His} writing in English has grown this term; the next step is a paragraph with one clear main idea.',
    src: 'GHS 315',
  },
  {
    id: 'lg-takes-part',
    text: '{He} [takes|take] part in class by speaking in English; the next step is taking part in writing as well.',
    src: 'GHS 307',
  },
  {
    id: 'lg-translation',
    text: '{He} can follow instructions in English when written as well as spoken; the next step is spoken instructions alone.',
    src: 'GHS 317',
  },
  {
    id: 'lg-reading',
    text: '{He} can read short texts in English; the next step is a longer text with a question about it.',
    src: 'GHS 319, 321',
  },
  {
    id: 'lg-listening',
    text: '{He} can follow English spoken slowly in class; the next step is following it at the usual pace.',
    src: 'GHS 320',
  },
  {
    id: 'lg-outside',
    text: '{He} can speak, read and write in English in class; the next step is using English with others between lessons.',
    src: 'GHS 306',
  },
];

globalThis.LANGUAGE_GOAL_LINES = LANGUAGE_GOAL_LINES; // bridge for what runs comment-bank.ts as plain text
