import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Work Wall on the Mac, in the sample class: whose work it shows, and that a grade given from it is saved.
@MainActor @Suite(.serialized)
struct WorkWallTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func hasLine(_ model: AssignmentsModel, _ card: Rules.WorkCard) -> Bool {
    model.page?.cards[card.id]?.menu.joined().contains { $0.id == "workWall" } == true
  }

  // Everyone the work was given to is on it, and work that takes nothing has none.
  @Test func theMenuHasTheWallWhereThereIsWorkToShowAndNoStudentPicked() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    var walls = 0
    for card in model.cards {
      let asked = Rules.WallAsked(sort: nil, show: .all, by: "")
      let shown = try await desk.door.rules.readWorkWall(model.classId, id: card.id, asked: asked)
      #expect((shown != nil) == hasLine(model, card))
      guard let order = shown?.wall.order else { continue }
      walls += 1
      #expect(Set(order) == Set(try await desk.door.rules.cardOrder(model.classId, assessmentId: card.id, shown: nil)))
      #expect(Set(order).count == order.count)
    }
    #expect(walls > 0 && walls < model.cards.count)
    model.pick(try await desk.door.readStudents(model.classId, order: .lastName).first?.id)
    try await model.read()
    #expect(model.student != nil && !model.cards.contains { hasLine(model, $0) })
  }

  @Test func theGraderGoesThroughThoseShownAndWhatItSavesIsOnTheWall() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    for card in model.cards where hasLine(model, card) {
      #expect(model.choose("workWall", on: card) == nil)
      let wall = try #require(model.wall)
      await wall.read()
      wall.show(.toGrade)
      await wall.read()
      guard let order = wall.shown?.wall.order, order.count > 1 else { continue }
      #expect(wall.shown?.sort == .toGrade)
      let other = try #require(model.cards.first { $0.id != card.id && !$0.isDraft })
      model.press(card)
      model.press(other)
      try await model.read()

      model.grade(card.id, from: order[1], only: order)
      try await until { model.grader != nil }
      let grader = try #require(model.grader)
      #expect(grader.place.order == order)
      guard let row = grader.shown.cards.first else { continue }
      grader.pick(3, on: row.rowId, for: grader.shown.cell)
      await grader.finish()
      // A group's grade is on the member pressed, whoever of them it was given on.
      let cell = model.cell(card.id, order[1])
      try await until { try await desk.door.readMark(cell).levels[row.rowId]?.level == 3 }
      model.grader = nil
      await wall.read()
      #expect(wall.shown?.wall.order == [order[0]] + order.dropFirst(2))
      wall.show(.toGrade)  // Pressed again, everyone shows.
      await wall.read()
      let graded = wall.shown?.wall.groups.flatMap(\.cards).first { $0.studentId == order[1] }
      #expect(graded?.isToGrade == false && graded?.level == 3)

      // Closed, both cards are still open, and the one graded has the level.
      model.wall = nil
      try await model.read()
      let open = model.cards.filter(\.isOpen)
      #expect(Set(open.map(\.id)) == [card.id, other.id])
      await model.readGrading(try #require(open.first { $0.id == card.id }))
      // A group is one block, under the member its grade was given on.
      let block = model.grading[card.id]?.blocks.first { $0.studentId == grader.shown.cell.studentId }
      let line = try #require(block).rows.first { $0.rowId == row.rowId }
      #expect(line?.line?.levels.first(where: \.isChosen)?.level == 3)
      return
    }
    Issue.record("No work of the sample class waits for a level")
  }

  @Test func addWorkOpenedFromTheWallComesBackToIt() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let list = try await desk.door.rules.readWorkPage(classId, asked: .nothing).list
    let lab = try #require((list.folders.flatMap(\.cards) + list.loose).first { $0.title == "Cell Microscope Lab" })
    let page = PageInWindow(desk, at: .page(.assignments))
    defer { page.close() }
    desk.openWork(WorkLink(classId: classId, open: lab.id, wall: .opened))
    try await until { page.spoken.window.attachedSheet != nil }
    desk.go(to: .addWork(lab.id), fromWall: true)
    try await until { desk.work?.page != nil && page.spoken.window.attachedSheet == nil }
    desk.backFromWork()
    try await until { desk.place == .page(.assignments) && page.spoken.window.attachedSheet != nil }
  }
}
