import SwiftUI
import TeacherKit

/// Printed Oct 30, or Changed Since Printed, after the student's name. Short of room, the printer alone, with its words
/// when pointed at (features/grader/web/Bar.tsx).
struct PrintedStamp: View {
  let printed: Rules.GraderPrinted

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space1) {
        printer
        Text(printed.words)
      }
      .fixedSize()
      printer
    }
    .font(.system(size: Look.textXs, weight: .medium))
    .foregroundStyle(printed.isChanged ? Look.score2Text : Look.text2)
    .help(printed.words)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(printed.words)
  }

  private var printer: some View { Image(systemName: "printer") }
}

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
