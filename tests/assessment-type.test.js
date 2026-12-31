/**
 * An assessment's Type (Colin, Nov 17: "There's no oral or presentation,
 * but there are media types ... maybe the teacher can just add more?").
 * The list in shared/constants.ts, how stored words read (Audio as Oral,
 * nothing rewritten), the form's field (teacher/assessment-type-field.ts)
 * and the Student page's Group By Type (teacher/student-groups.ts).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('the type list', () => {
  it('is the ten kinds of task, in the form order, with no media types', () => {
    expect(ASSESSMENT_TYPES.map(assessmentTypeLabel)).toEqual([
      'Written',
      'Test',
      'Quiz',
      'Project',
      'Lab',
      'Presentation',
      'Oral',
      'Performance',
      'Observation',
      'Conversation',
    ]);
    ['audio', 'video', 'photo'].forEach(t => expect(ASSESSMENT_TYPES).not.toContain(t));
  });

  it('reads Audio as Oral and keeps Video and Photo as their own word', () => {
    expect(assessmentTypeOf({ evidenceType: 'audio' })).toBe('oral');
    expect(assessmentTypeLabel('audio')).toBe('Oral');
    expect(assessmentTypeOf({ evidenceType: 'video' })).toBe('video');
    expect(assessmentTypeLabel('photo')).toBe('Photo');
  });

  it("matches a built-in whatever its case, and keeps a teacher's own word as typed", () => {
    expect(assessmentTypeKey('  ORAL ')).toBe('oral');
    expect(assessmentTypeKey('Socratic   Seminar')).toBe('Socratic Seminar');
    expect(assessmentTypeLabel('debate')).toBe('Debate');
    expect(assessmentTypeLabel('')).toBe('No Type');
    expect(assessmentTypeKey('x'.repeat(50))).toHaveLength(ASSESSMENT_TYPE_MAX_LENGTH);
  });

  it("lists a class's added types once each, A to Z, leaving out the list and retired words", () => {
    const added = addedAssessmentTypes([
      { evidenceType: 'Socratic Seminar' },
      { evidenceType: 'debate' },
      { evidenceType: 'Debate' },
      { evidenceType: 'written' },
      { evidenceType: 'audio' },
      { evidenceType: 'video' },
      { evidenceType: '' },
    ]);
    expect(added).toEqual(['debate', 'Socratic Seminar']);
  });
});
