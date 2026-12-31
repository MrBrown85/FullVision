/* The format of the built-in comment bank. The sentences are data/comment-bank/; scripts/build-comment-bank.mjs checks
   each against these lists and writes shared/comment-bank.js. A new condition, slot or claim is added here and in
   shared/comment-bank/, which gives it its meaning. */

import { PROF_LABELS } from './constants.ts';

/** Each group of sentences, and BC's part of a comment it belongs to. */
export const GROUPS = {
  'Habits in Class': 'habits',
  'More Habits in Class': 'habits',
  'Habits That Would Help': 'habits',
  'Strong Habits': 'habits',
  Attendance: 'habits',
  'Habit Ratings': 'habits',
  'Not Handed In': 'habits',
  Grade: 'now',
  'How Much Evidence': 'now',
  Growth: 'now',
  'Even Marks': 'now',
  Overall: 'now',
  'Examples From Work': 'now',
  'IE Problem': 'now',
  'Next Step': 'go',
  'IE Plan': 'go',
  'IE Deadline': 'go',
  'IE Meeting': 'how',
  'For the Family': 'how',
} as const;

/** The kinds of class. */
export const SUBJECTS = ['socials', 'science', 'math', 'ela', 'arts', 'pe', 'adst', 'career', 'languages'] as const;

export const HABITS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'] as const;

/** The story of the student's term a sentence was written for. */
export const STORIES = ['climb', 'hidden', 'newcomer'] as const;

/** The keys of the competency-to-skill table (SKILLS in shared/comment-bank/skill-table.ts). */
export const SKILLS = [
  'applying',
  'budgeting',
  'business',
  'camera',
  'cause',
  'coding',
  'collaborating',
  'communicating',
  'connecting',
  'continuity',
  'conventions',
  'creating',
  'culture',
  'designing',
  'documenting',
  'drafting',
  'elements',
  'estimating',
  'ethical',
  'evaluating',
  'evidence',
  'exploring',
  'fabricating',
  'fitness',
  'foodPrep',
  'grammar',
  'graphs',
  'influences',
  'information',
  'inquiry',
  'interview',
  'leading',
  'listening',
  'making',
  'materials',
  'media',
  'movement',
  'notation',
  'nutrition',
  'outdoor',
  'pacing',
  'patterns',
  'performing',
  'perspective',
  'planning',
  'postSecondary',
  'procedures',
  'processing',
  'questioning',
  'reading',
  'reasoning',
  'reflecting',
  'relationships',
  'revising',
  'safety',
  'self',
  'sewing',
  'sharing',
  'significance',
  'solving',
  'speaking',
  'strategy',
  'stress',
  'substances',
  'technique',
  'testing',
  'thinking',
  'tools',
  'understanding',
  'vocabulary',
  'wellbeing',
  'wordProblems',
  'writing',
] as const;

/** Emerging to Extending. */
const WORDS = Object.values(PROF_LABELS).slice(1);

/** A habit's rating: 1 Rarely, 2 Sometimes, 3 Usually, 4 Consistently. */
const RATINGS = [1, 2, 3, 4] as const;

/** What must be so for a sentence to be offered: every key it has must match the student. */
export const WHEN = {
  /** The kind of grade sentence. C− has its own; ie and the two goals replace the grade. */
  grade: ['letter', 'letterClose', 'cminus', 'cminusClose', 'proficiency', 'ie', 'languageGoals', 'iepGoals'],
  standing: WORDS,
  completes: RATINGS,
  ready: RATINGS,
  others: RATINGS,
  part: RATINGS,
  feedback: RATINGS,
  devices: RATINGS,
  path: ['ie'],
  /** Work marked Missing; marks on fewer of the class's marked work; none of it; or under 50%. */
  ieProblem: ['missing', 'marks', 'noMarks', 'low'],
  nextSkill: SKILLS,
  strongSkill: SKILLS,
  /** The strongest skill, or one of a tie at the top. */
  topSkill: SKILLS,
  strengthWord: WORDS,
  evenWord: WORDS,
  highestWord: WORDS,
} as const;

/** The student by role; [is|are] in a text agrees with the {he} before it. */
export const ROLE_SLOTS = ['He', 'he', 'him', 'His', 'his', 'course'] as const;

/** The facts a sentence can need. A text prints one as {slot}; some are only needed ({topSkill}, {climb}). */
export const NEEDS = [
  'evenResults',
  'gradeLetter',
  'gradeStanding',
  'gradeNext',
  'spread',
  'spreadAll',
  'progressSkill',
  'progressFrom',
  'progressTo',
  'hiSkill',
  'hiComp',
  'altSkill',
  'altComp',
  'evenSkill',
  'piece',
  'pieceWork',
  'pieceSkill',
  'pieceComp',
  'pieceTest',
  'bestNote',
  'levelStep',
  'tentStep',
  'habitsStrong',
  'habitsUsually',
  'habitsUsuallyShort',
  'habitsSteady',
  'habitsSomeDays',
  'habitsStrongMore',
  'habitsUsuallyMore',
  'habitsUsuallyMoreShort',
  'habitHelpOne',
  'habitsHelpTwo',
  'habitStrengths',
  'attendance',
  'strongHabits',
  'absentClasses',
  'absentOnly',
  'lateTimes',
  'lateOnly',
  'gradeWord',
  'missingWork',
  'markedMine',
  'markedClass',
  'markedMany',
  'markedOne',
  'ieDeadline',
  'bestPiece',
  'assignment',
  'strengthNow',
  'climb',
  'strengths',
  'hidden',
  'newcomer',
  'evenWord',
  'strongSkill',
  'topSkill',
  'highestSkill',
  'highestTop',
  'nextSkill',
  'missingCount',
  'missingMany',
  'missingGroup',
  'missingTitle',
  'missingTitles',
] as const;

/** The needs that hold a skill or a next step in words. Those words can hold the student's roles and a verb of their own,
    as a sentence does: "form {his} own answers", "explain what {he} [has|have] learned". */
export const SKILL_NEEDS = [
  'strengths',
  'strength',
  'strengthNow',
  'progressSkill',
  'evenSkill',
  'highestSkill',
  'pieceSkill',
  'hiSkill',
  'altSkill',
  'tentStep',
  'nextSkill',
  'levelStep',
] as const;

/** What a sentence says is true of the student, each checked against the marks before it is used. */
export const CLAIMS = [
  'grade',
  'evenResults',
  'spread',
  'improved',
  'highest',
  'altStrength',
  'bestPiece',
  'nextStep',
  'habits',
  'attendance',
  'ie',
  'notHandedIn',
  'marks',
  'lowMarks',
  'deadline',
  'strength',
  'newcomer',
] as const;

export type Group = keyof typeof GROUPS;
export type Part = (typeof GROUPS)[Group];
export type Subject = (typeof SUBJECTS)[number];
export type When = { [K in keyof typeof WHEN]?: (typeof WHEN)[K][number] };

/** A sentence of the bank. */
export interface BankSentence {
  /** Kept in saved comments, so never changed and never used again. */
  id: string;
  part: Part;
  group: Group;
  text: string;
  needs?: (typeof NEEDS)[number][];
  when?: When;
  /** The kinds of class it is for; with none, any. */
  subjects?: Subject[];
  /** The kinds of class it is not for. */
  except?: Subject[];
  story?: (typeof STORIES)[number];
  /** Built from `when`: the word, the next step's skill, and the habit with its rating. */
  standing?: When['standing'];
  skill?: When['nextSkill'];
  habit?: (typeof HABITS)[number];
  level?: (typeof RATINGS)[number];
  /** The most words it may run to, when that is over 20. */
  maxWords?: number;
  /** It names a phone. */
  phone?: true;
  /** Only after a grade sentence that says the marks are even. */
  afterEven?: true;
  /** Offered in Browse Sentences, never drafted by Generate. */
  generate?: false;
  /** It gives the student a next step, so a comment holds one. */
  advises?: true;
  /** [] when it says nothing about the student: such a sentence can stand in for one that is no longer true. */
  claims: (typeof CLAIMS)[number][];
  /** 'new', 'GHS <code>' for the school's own bank, or a line of the generator before it. */
  src: string;
}

/** A Grade sentence as it was worded before, which a saved comment may hold. */
export type OldWording = Pick<BankSentence, 'id' | 'part' | 'group' | 'text'>;

export interface CommentBank {
  parts: { id: Part; title: string }[];
  sentences: BankSentence[];
  /** Never offered. A saved comment that holds one is still read and checked by it. */
  retired: (BankSentence | OldWording)[];
}
