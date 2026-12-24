// The fixed words of the parts that say grades. The web and the Mac app both take them from here (Rules+Made.swift,
// `PrintReportsLabels`).
export const LABELS = {
  /** A table's headings. */
  category: 'Category',
  weight: 'Weight',
  assessments: 'Assessments',
  grade: 'Grade',
  group: 'Group',
  competency: 'Competency',
  now: 'Now',
  change: 'Change',
  pieces: 'Pieces of Work',
  /** The competencies' part, and a Proficiency class's grade for a category. */
  proficiency: 'Proficiency',
  /** The competencies' first row. */
  overall: 'Overall',
  otherCompetencies: 'Other Competencies',
  /** Missing Work with nothing in it, before the day. */
  none: 'None',
  legend: 'BC Proficiency Scale',
  attendance: 'Attendance',
  nextSteps: 'Next Steps',
  teacherComment: 'Teacher Comment',
  selfAssessment: 'Core Competency Self-Assessment',
  workHabits: 'Work Habits',
  studentPage: 'Your Student Page',
} as const;
