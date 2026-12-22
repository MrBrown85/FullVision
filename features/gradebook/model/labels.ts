// The Gradebook's fixed words: its labels, and what they say under the pointer. The web page and the Mac app both take
// them from here (Rules+Made.swift, `GradebookLabels`), so neither can word a button its own way.
export const LABELS = {
  scores: 'Scores',
  competencies: 'Competencies',
  viewMode: 'View Mode',
  search: 'Search…',
  searchStudents: 'Search Students',
  clearSearch: 'Clear Search',
  show: 'Show',
  newAssessment: '+ New Assessment',
  newestFirst: 'Newest First',
  newestFirstTip: 'Put the latest assessments on the left',
  student: 'Student',
  overall: 'Overall',
  classAverage: 'Class Average',
  rubricColumns: 'Rubric Columns',
  rubricsByCompetency: 'Rubrics by Competency',
  rubricsByCriterion: 'Rubrics by Criterion',
  addStudents: 'Add Students',
  clearFilters: 'Clear Filters',
  showAllStudents: 'Show All Students',
  key: 'Key',
} as const;
