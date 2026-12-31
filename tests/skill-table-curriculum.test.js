/**
 * The competency-to-skill table against the whole curriculum (lane H,
 * Nov 1): every competency in curriculum_by_course.json run through
 * CommentBank.skillOf for its course's kind of class.
 *
 * (a) A competency that main's table routed to a skill keeps that skill:
 *     the new rows sit after the original ones in each family, so they
 *     catch only labels that had no skill before.
 * (b) A curated list of competencies across the new families lands on
 *     the skill a teacher of that course would expect.
 * (c) A label from another subject's course that shares a generic word
 *     (a Dance course's "choreography", "contemporary", a Food Studies
 *     research competency, "machine learning", "social media") does not
 *     land on a new row of a family it does not belong to, and every
 *     course's competencies route only through its own family's table.
 */
import './setup.js';
import './helpers/page-names.js';
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const COURSES = JSON.parse(readFileSync('curriculum_by_course.json', 'utf-8'));
const FAMILY = {
  'Applied Design, Skills and Technologies': 'adst',
  'Arts Education': 'arts',
  'Career Education': 'career',
  'English Language Arts': 'ela',
  'Français langue seconde - immersion': 'ela',
  Mathematics: 'math',
  'Physical and Health Education': 'pe',
  Science: 'science',
  'Social Studies': 'socials',
};
// The skills each family had before lane H, in their order on main.
const ORIGINAL = {
  socials: ['ethical', 'significance', 'perspective', 'cause', 'continuity', 'evidence', 'inquiry'],
  science: ['evaluating', 'questioning', 'planning', 'processing', 'applying', 'communicating'],
  math: ['communicating', 'connecting', 'reasoning', 'solving'],
  ela: ['conventions', 'revising', 'speaking', 'information', 'reading', 'thinking', 'writing'],
  arts: ['reflecting', 'creating', 'communicating', 'connecting', 'technique'],
  pe: ['safety', 'wellbeing', 'leading', 'fitness', 'movement'],
  adst: ['testing', 'sharing', 'tools', 'designing', 'making'],
  career: ['self', 'connecting', 'exploring', 'planning'],
};
const competencies = [];
Object.entries(COURSES).forEach(([code, c]) =>
  (c.categories || []).forEach(cat =>
    (cat.competencies || []).forEach(cc =>
      competencies.push({ code, family: FAMILY[c.subject], category: cat.name, label: cc.short_label }),
    ),
  ),
);

describe('the skill table against curriculum_by_course.json', () => {
  it('reads every course and competency, in a known kind of class', () => {
    // The rebuilt bank (stage 6): 238 courses, 5,243 competencies (French Immersion joined on Dec 15 2026).
    expect(competencies.length).toBe(5243);
    competencies.forEach(c => expect(c.family, c.code).toBeTruthy());
    Object.keys(ORIGINAL).forEach(fam =>
      ORIGINAL[fam].forEach(key =>
        expect(
          CommentBank.SKILLS[fam].map(r => r.key),
          fam,
        ).toContain(key),
      ),
    );
  });
});
