import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// Shake to Undo puts a level back (Grading.offerUndo, data-api/undo.ts): newest first, only real changes, and never a
/// cell changed since.
@MainActor
struct ShakeUndoTests {
  /// Demo Mode's class, on the first row of a lab for one student.
  private struct Lab {
    let door: Door
    let cell: Rules.Cell
    let row: Rules.RowId

    /// Picks a level by its key, and answers what Undo takes back.
    func pick(_ key: Double) async throws -> Door.ChangeId? {
      try await door.rules.phoneLevelPicked(cell, rowId: row, key: key, byCompetency: false).change
    }

    /// "Proficient", as it is saved.
    func level() async throws -> String {
      let card = try await door.rules.readPhoneGradeCard(
        cell.classId, assessmentId: cell.assessmentId, studentId: cell.studentId, byCompetency: false)
      return try #require(card).parts[0].rows[0].level?.spoken ?? "none"
    }
  }

  private func lab() async throws -> Lab {
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let engine = Engine(store: store, host: nil)
    try await engine.start()
    _ = try await engine.call("FullVisionTeacher.startDemo()")
    _ = try await engine.call("FullVisionTeacher.open()")
    let cell = Rules.Cell(
      classId: .init(rawValue: "sci8"), studentId: .init(rawValue: "st2"), assessmentId: .init(rawValue: "sci8a1"))
    let door = Door(engine)
    let card = try await door.rules.readPhoneGradeCard(
      cell.classId, assessmentId: cell.assessmentId, studentId: cell.studentId, byCompetency: false)
    return Lab(door: door, cell: cell, row: try #require(card).parts[0].rows[0].rowId)
  }

  @Test func undoPutsLevelsBackNewestFirst() async throws {
    let lab = try await lab()
    let before = try await lab.level()
    let first = try #require(try await lab.pick(2))
    let second = try #require(try await lab.pick(3))
    #expect(try await lab.level() == "Proficient")
    _ = try await lab.door.undoChange(second)
    #expect(try await lab.level() == "Developing")
    _ = try await lab.door.undoChange(first)
    #expect(try await lab.level() == before)
  }

  @Test func aRefusedChangeOrOneThatDoesNothingIsNotKept() async throws {
    let lab = try await lab()
    let quiz = Rules.Cell(
      classId: lab.cell.classId, studentId: lab.cell.studentId, assessmentId: .init(rawValue: "sci8q1"))
    let refused = try await lab.door.rules.phoneScoreLeft(quiz, text: "999999", called: "Noor")
    #expect(!refused.words.isEmpty)
    #expect(refused.change == nil)
    _ = try await lab.pick(4)
    // Extending takes no +.
    let nothing = try await lab.door.rules.phoneSignPicked(lab.cell, rowId: lab.row, sign: 1, byCompetency: false)
    #expect(nothing.change == nil)
  }

  @Test func aCellChangedSinceIsLeftAlone() async throws {
    let lab = try await lab()
    // The newer mark is neither the first one nor the one Undo would put back.
    #expect(try await lab.level() != "Proficient")
    let first = try #require(try await lab.pick(2))
    _ = try await lab.pick(3)
    _ = try await lab.door.undoChange(first)
    #expect(try await lab.level() == "Proficient")
  }
}
