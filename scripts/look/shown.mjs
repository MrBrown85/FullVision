// What Colin's page shows, in his order (Dec 25 2026: Assignments and Reporting first). At most three views a page.

/** The branch folder whose Mac pictures are shown, and the page he likes as it is: shown, with nothing beside it. */
export const NOW = 'claude/joined';
export const KEPT = { page: 'Dashboard', mac: 'dash-top-light' };

/** A box the Mac draws alone: the part of React's picture to set beside it, as [x, y, width, height] in points. */
export const BOXES = {
  'reporting--print-box': [240, 90, 960, 720],
  'reporting--print-grades': [240, 90, 960, 720],
};

export const SHOWN = {
  Assignments: ['assignments--list', 'assignments--card', 'assignments--bulk'],
  'New Assessment': ['new-assessment--empty', 'new-assessment--details', 'new-assessment--rubric'],
  'Write Comments': ['reporting--comments', 'reporting--comments-generated', 'reporting--comments-list'],
  'Print Reports': ['reporting--print', 'reporting--print-choices', 'reporting--print-box'],
  'Print Grades': ['reporting--print-grades'],
  'Work Wall and Split the Scan': ['assignments--work-wall', 'assignments--split'],
  Grader: ['grader--rubric', 'grader--points'],
  Gradebook: ['gradebook--grid', 'gradebook--class-results'],
  Quizzes: ['quizzes--answers', 'quizzes--question', 'quizzes--making'],
  Student: ['student--overview', 'student--comps', 'student--grades'],
  Observations: ['observations--page'],
  Bulletins: ['bulletins--writing'],
  'Class Settings': ['class-settings--details', 'class-settings--students', 'class-settings--grading'],
};
