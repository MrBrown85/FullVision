import FullVisionKit
import StudentAPI

// The server's rubric rows, in the Kit's plain values, for the cards both apps draw.

extension RubricCheck {
  init(_ check: ResultCheck) { self.init(id: check.id, label: check.label, ticked: check.ticked) }
}

extension RubricLevel {
  init(_ step: ResultStep) {
    self.init(
      level: step.level, name: step.name, descriptor: step.descriptor, checks: step.checks.map(RubricCheck.init),
      you: step.you == true)
  }
}

extension RubricRow {
  init(_ row: ResultRow) {
    self.init(
      id: row.id, name: row.name, level: row.level, text: row.text, comment: row.comment, beyond: row.beyond,
      own: row.own, levelName: row.levelName, was: row.was, whole: (row.whole ?? []).map(RubricLevel.init))
  }
}
