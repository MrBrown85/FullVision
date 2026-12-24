import TeacherKit

extension Grader {
  /// Opens Print on the student on screen, once what is typed is saved: the sheet has it.
  func print() {
    let cell = shown.cell
    leave()
    inTurn { [self] in
      printing = PrintWork(classId: cell.classId, assessmentId: cell.assessmentId, studentId: cell.studentId)
    }
  }

  /// It was sent to the printer, and the scored students on it are marked printed.
  func printed(_ told: Rules.WorkTold?) {
    guard let told else { return }
    tell(Rules.GraderTold.of(words: told.words, lasts: told.lasts, change: told.change))
  }
}
