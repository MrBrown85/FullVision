import SwiftUI
import TeacherKit

/// One quiz's answers, and where its page opens: which way of grading, on whom, at which answer.
struct QuizLink: Hashable {
  let classId: Door.ClassId
  let id: Door.AssessmentId
  var view = Rules.QuizView.student
  var student: Door.StudentId?
  /// By Question, the one it starts at. '' for the first.
  var question = ""
  /// Lists only the students whose grade has changed, or who sent fixes.
  var onlyChanged = false
  /// Lists only those Assignments' Show means.
  var show = Rules.WorkShow.all
}

struct BesideQuiz {
  /// Those a pointed-at answer is from, lit in the class list.
  var lit: Set<Door.StudentId> = []
  /// Where its page was opened from.
  var from: Place?
  /// The column of the Gradebook it was opened from.
  var column: Door.RowId?
  /// The score the Gradebook opens on, after Back.
  var back: ScoreAt?
}

extension Desk {
  /// Back to where the quiz was opened from: the Gradebook on the student it ended on, Assignments with its card open, or
  /// the page as it was. With nothing behind it, its card.
  func leaveQuiz(_ link: QuizLink, on student: Door.StudentId?) {
    switch besideQuiz.from {
    case .page(.assignments), nil: openWork(WorkLink(classId: link.classId, open: link.id))
    case .page(.gradebook):
      besideQuiz.back = (student ?? link.student).map {
        ScoreAt(
          cell: Door.Cell(classId: link.classId, studentId: $0, assessmentId: link.id), rowId: besideQuiz.column)
      }
      place = .page(.gradebook)
    case let from?: place = from
    }
  }

  func openQuiz(_ link: QuizLink) {
    Task {
      if link.classId != classId { await openClass(link.classId) }
      // Add Work may have kept the class, with files still to put away.
      guard link.classId == classId else { return }
      if case .quiz = place {} else { besideQuiz.from = place }
      place = .quiz(link)
    }
  }

  /// A quiz's score opens the Quizzes page, not the Grader. False when the work has no quiz.
  func opensQuiz(
    _ classId: Door.ClassId, _ id: Door.AssessmentId, on student: Door.StudentId?, show: Rules.WorkShow = .all
  ) async -> Bool {
    guard (try? await door.hasQuiz(classId, assessmentId: id)) == true else { return false }
    openQuiz(QuizLink(classId: classId, id: id, student: student, show: show))
    return true
  }
}

/// "18 Answered · Confirm Levels", on a quiz's card on Assignments. The page reads it with the card: sixty cards that each
/// asked for their own held every other question up.
struct QuizLine: View {
  let classId: Door.ClassId
  let id: Door.AssessmentId
  let show: Rules.WorkShow
  let line: Rules.QuizCardLine
  @Environment(Desk.self) private var desk

  var body: some View {
    Button(line.words) {
      desk.openQuiz(QuizLink(classId: classId, id: id, onlyChanged: line.onlyChanged, show: show))
    }
    .buttonStyle(.plain)
    .foregroundStyle(Look.link)
    .fontWeight(.semibold)
    .pointerStyle(.link)
  }
}
