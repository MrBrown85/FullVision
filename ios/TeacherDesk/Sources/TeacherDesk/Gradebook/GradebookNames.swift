import Foundation
import TeacherKit

/// The menu on a student's name. Its lines, what each counts and what it does are the page rules' (model/nameActs.ts):
/// this carries the answer to the screen.
extension GradebookModel {
  /// A student's row and the work on screen: what the menu on their name counts and marks.
  func nameRow(_ student: Door.StudentId, _ desk: Desk) -> Rules.NameRow? {
    guard let shown, let classId = desk.classId, shown.sheet.rows.contains(where: { $0.student.id == student })
    else { return nil }
    return Rules.NameRow(
      classId: classId, studentId: student, shown: shown.sheet.pieces.map(\.assessment.id),
      only: choices?.filters.students ?? [])
  }

  /// The menu on a name, as the row is now.
  func nameMenu(_ row: Rules.NameRow, _ desk: Desk) async -> MenuAsked {
    guard let groups = try? await desk.door.rules.nameMenuAt(row) else { return MenuAsked() }
    return MenuAsked(groups)
  }

  /// Does a line of a name's menu, or of a list it opens.
  func choose(name id: String, on row: Rules.NameRow, _ desk: Desk) {
    inTurn { [self] in
      guard let chose = try? await desk.door.rules.nameChose(row, id: id) else { return }
      if chose.observes { observe(row.classId, [row.studentId], nil, isList: false, desk) }
      if chose.opensPage { desk.place = .student(row.studentId) }
      if let only = chose.only { narrow(to: only) }
      if let copies = chose.copies {
        // Said with no Undo: there is nothing to take back.
        tell(Rules.Told(words: copy(copies.text) ? copies.done : copies.failed, change: nil, takingBack: nil))
      }
      if let told = chose.told { tell(told) }
    }
  }
}

/// The card on a student's name. What it says is the page rules' (model/nameCard.ts).
extension GradebookModel {
  func nameCard(_ student: Door.StudentId, _ desk: Desk) async -> Rules.NameCardShown? {
    guard let classId = desk.classId else { return nil }
    return try? await desk.door.rules.nameCardAt(classId, studentId: student)
  }
}

extension Rules.Told {
  /// There is something for Undo to take back. A list copied has nothing.
  var hasUndo: Bool { change != nil || takingBack != nil }
}
