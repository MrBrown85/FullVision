/* The support lines a teacher can tick for a class. */
import { ADDED_SUPPORT_LINES } from './support-lines-added.ts';

/* Support lines a teacher can tick for a class: what they will do in
   class. FullVision never puts one in a comment the teacher did not
   choose. `families` limits a line to some kinds of class (none: every
   class); `fits` names the skills (SKILLS keys) and habits (HABITS keys)
   the line helps with, so each student gets the one that fits. */
export const SUPPORT_LINES: CbSupportDef[] = [
  { id: 'sl-missing', text: 'In class, I will ask about missing work each week.', fits: ['completes'] },
  {
    id: 'sl-revise',
    text: 'In class, there will be time to revise one piece using feedback.',
    fits: ['feedback', 'revising', 'testing'],
  },
  {
    id: 'sl-checklist',
    text: 'In class, I will give a short checklist for each assignment.',
    fits: ['completes', 'ready', 'conventions'],
  },
  {
    id: 'sl-sources',
    families: ['socials'],
    text: 'In class, I will give feedback on source work each week.',
    fits: ['evidence', 'perspective', 'significance', 'inquiry'],
  },
  {
    id: 'sl-paragraph',
    families: ['socials', 'ela'],
    text: 'In class, I will model how to plan a paragraph before writing.',
    fits: ['cause', 'continuity', 'ethical', 'writing', 'thinking', 'reading'],
  },
  {
    id: 'sl-partner-sources',
    families: ['socials'],
    text: 'In class, I will pair the student with a partner for source work.',
    fits: ['evidence', 'perspective', 'inquiry', 'others'],
  },
  {
    id: 'sl-drafts',
    families: ['ela'],
    text: 'In class, I will give feedback on each draft before the final copy.',
    fits: ['writing', 'revising', 'conventions'],
  },
  {
    id: 'sl-partner-reading',
    families: ['ela'],
    text: 'In class, I will pair the student with a partner to talk about the reading.',
    fits: ['reading', 'speaking', 'thinking', 'part'],
  },
  {
    id: 'sl-labs',
    families: ['science'],
    text: 'In class, I will give feedback on each lab write-up.',
    fits: ['communicating', 'processing', 'evaluating'],
  },
  {
    id: 'sl-plan-lab',
    families: ['science'],
    text: 'In class, I will model how to plan an investigation before starting it.',
    fits: ['planning', 'questioning'],
  },
  {
    id: 'sl-partner-lab',
    families: ['science'],
    text: 'In class, I will pair the student with a partner for lab work.',
    fits: ['planning', 'processing', 'others'],
  },
  {
    id: 'sl-steps',
    families: ['math'],
    text: 'In class, I will check the steps on practice problems each week.',
    fits: ['communicating', 'reasoning', 'solving'],
  },
  {
    id: 'sl-model-steps',
    families: ['math'],
    text: 'In class, I will model how to show each step of a solution.',
    fits: ['communicating', 'reasoning'],
  },
  {
    id: 'sl-partner-math',
    families: ['math'],
    text: 'In class, I will pair the student with a partner for problem solving.',
    fits: ['solving', 'connecting', 'others'],
  },
  {
    id: 'sl-progress',
    families: ['arts'],
    text: 'In class, I will give feedback on each piece while it is in progress.',
    fits: ['creating', 'technique', 'reflecting'],
  },
  {
    id: 'sl-plan-piece',
    families: ['arts'],
    text: 'In class, I will model how to plan a piece before starting it.',
    fits: ['creating', 'connecting'],
  },
  {
    id: 'sl-partner-arts',
    families: ['arts'],
    text: 'In class, I will pair the student with a partner to give and get feedback.',
    fits: ['reflecting', 'communicating', 'others'],
  },
  {
    id: 'sl-one-skill',
    families: ['pe'],
    text: 'In class, I will give one skill to focus on each unit.',
    fits: ['movement', 'fitness'],
  },
  {
    id: 'sl-partner-pe',
    families: ['pe'],
    text: 'In class, I will pair the student with a partner for skill practice.',
    fits: ['movement', 'leading', 'others'],
  },
  {
    id: 'sl-stages',
    families: ['adst'],
    text: 'In class, I will check each stage of a project with the student.',
    fits: ['designing', 'making', 'testing'],
  },
  {
    id: 'sl-plan-project',
    families: ['adst'],
    text: 'In class, I will model how to plan a project before starting it.',
    fits: ['designing', 'tools'],
  },
  {
    id: 'sl-goals',
    families: ['career'],
    text: 'In class, I will talk about goals and plans each month.',
    fits: ['planning', 'self', 'exploring'],
  },
  ...ADDED_SUPPORT_LINES,
];
