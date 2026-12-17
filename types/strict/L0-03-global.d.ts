// Added for batch L0-03: a criterion on the phone may hold the checkboxes of an Advanced Rubric
// (shared/rubric-checks.js reads `checks`). Types only: nothing here runs.
interface PhoneCriterion {
  checks?: FvRubricCheck[];
}
