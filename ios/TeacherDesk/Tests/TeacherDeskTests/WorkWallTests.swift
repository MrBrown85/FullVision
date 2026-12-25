import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Work Wall on the Mac, in the sample class: whose work it shows, and that a grade given from it is saved.
@MainActor @Suite(.inTime, .serialized)
struct WorkWallTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func hasLine(_ model: AssignmentsModel, _ card: Rules.WorkCard) -> Bool {
    model.page?.cards[card.id]?.menu.joined().contains { $0.id == "workWall" } == true
  }

  @Test func whatTheGraderSavesIsOnTheWall() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    for card in model.cards where hasLine(model, card) {
      model.choose("workWall", on: card)
      let wall = try #require(model.wall)
      await wall.read()
      wall.show(.toGrade)
      await wall.read()
      guard let order = wall.shown?.wall.order, order.count > 1 else { continue }
      model.grade(card.id, from: order[1], only: order)
      try await until { model.grader != nil }
      let grader = try #require(model.grader)
      guard let row = grader.shown.cards.first else { continue }
      grader.pick(3, on: row.rowId, for: grader.shown.cell)
      await grader.finish()
      // A group's grade is on the member pressed, whoever of them it was given on.
      let cell = model.cell(card.id, order[1])
      try await until { try await desk.door.readMark(cell).levels[row.rowId]?.level == 3 }
      model.grader = nil
      await wall.read()
      wall.show(.toGrade)  // Pressed again, everyone shows.
      await wall.read()
      let graded = wall.shown?.wall.groups.flatMap(\.cards).first { $0.studentId == order[1] }
      #expect(graded?.isToGrade == false && graded?.level == 3)
      return
    }
    Issue.record("No work of the sample class waits for a level")
  }
}
