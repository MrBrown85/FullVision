import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings' Students on the Mac: who a class list adds and changes, and a student who leaves and comes back
/// (docs/plans/class-settings-parity.md C, E and G).
@MainActor
struct ClassStudentsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func opened() async throws -> ClassStudentsModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = ClassStudentsModel(desk, try #require(desk.classId))
    try await model.read()
    return model
  }

  private func file(_ text: String) throws -> URL {
    let url = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).csv")
    try Data(text.utf8).write(to: url)
    return url
  }

  @Test("G14 G15 G18 G19 G21: a class list changes only what is ticked, and nothing until Save Changes")
  func importsAClassList() async throws {
    let model = try await opened()
    let rows = try #require(model.shown?.rows)
    let known = try #require(rows.first { !$0.number.isEmpty })
    let list = ClassListFile(model.desk, model.classId)
    await list.take(
      try file(
        "Student Number,First Name,Last Name\n\(known.number),Renamed,\(known.lastName)\n99001,Zephyrine,Quill\n99002,Barnaby,Finch\n"
      ))
    let review = try #require(list.review)
    await review.read()
    let shown = try #require(review.shown)
    #expect(shown.added.map(\.firstName) == ["Zephyrine", "Barnaby"] && shown.renamed.map(\.was) == [known.fullName])
    #expect(shown.missing.count == rows.count - 1 && shown.missing.allSatisfy { !$0.isOn })
    review.tick([try #require(shown.added.last).key], false)
    try await until { review.shown?.added.last?.isOn == false }
    try await model.read()
    #expect(model.shown?.rows == rows)

    model.imported = try #require(await review.save())
    try await model.read()
    let now = try #require(model.shown?.rows)
    #expect(now.count == rows.count + 1 && now.contains { $0.firstName == "Zephyrine" && model.isNew($0) })
    #expect(!now.contains { $0.firstName == "Barnaby" } && now.first { $0.key == known.key }?.firstName == "Renamed")
    // A second press saves nothing more.
    #expect(model.imported?.addedIds.count == 1)
  }

  @Test("E1 E3 E4 E5: withdrawn, a student is out of the class and listed, and Undo brings them back")
  func withdrawsAndReturns() async throws {
    let model = try await opened()
    let row = try #require(model.shown?.rows.first)
    model.askToWithdraw(row)
    try await until { model.leaving != nil }
    #expect(model.leaving?.asks.words.first?.contains(row.fullName) == true)
    model.withdraw(row)
    try await until { model.left != nil }
    try await model.read()
    #expect(model.shown?.rows.contains { $0.key == row.key } == false)
    #expect(model.withdrawn.map(\.student.name) == [row.fullName])
    model.reenrol(row.id)
    try await until {
      try await model.read()
      return model.withdrawn.isEmpty && model.shown?.rows.contains { $0.key == row.key } == true
    }
  }

  // O5: whole-number percents follow grades 10 to 12, so a new grade level can move a grade.
  @Test("O5: a grade level that would move a grade is saved only on yes")
  func aGradeLevelThatMovesAGradeAsks() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    // Whose grades move is the rules' to say (tests/class-settings-moves.test.js). The sample class's never do by this.
    _ = try await desk.door.engine.call(
      """
      globalThis.FullVisionRules = { ...FullVisionRules,
        askGradeLevel: () => ({ title: 'Asks', words: ['3 students’ grades would change.'], yes: 'Change' }) }
      """)
    let model = ClassSettingsModel(desk, classId)
    try await model.read()
    let was = try #require(model.details?.grade)
    model.boxes.binding(to: .grade, saved: was).wrappedValue = "11"
    await model.boxes.finish()
    try await model.read()
    #expect(model.askingGrade?.asks.title == "Asks" && model.details?.grade == was)
    model.changeGrade(to: "11")
    try await until { model.details?.grade == "11" }
  }
}
