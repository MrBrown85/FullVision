import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Grades given and returned from an open card on the Mac, and what a save of the form asks first.
@MainActor
struct AssignmentsGradingTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// A page, and one of its cards open.
  private struct Opened {
    let model: AssignmentsModel
    let card: Rules.WorkCard
    let open: Rules.OpenCard
  }

  /// The sample class's page, with a card of this kind of work.
  private func opened(_ kind: Door.Scoring) async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    for card in model.cards where !card.isDraft {
      let asked = try #require(model.ask)
      let open = try await desk.door.rules.readOpenCard(
        model.classId, assessmentId: card.id, asked: asked, shown: nil)
      guard let open, open.kind == kind, open.blocks.contains(where: { !$0.isLocked && !$0.isGroup }) else { continue }
      model.press(card)
      try await model.read()
      let now = try #require(model.cards.first { $0.key == card.key })
      await model.readGrading(now)
      return Opened(model: model, card: now, open: try #require(model.grading[now.id]))
    }
    throw CancellationError()
  }

  private func mark(_ model: AssignmentsModel, _ cell: Door.Cell) async throws -> Door.Mark {
    try await model.desk.door.readMark(cell)
  }

  @Test func aLevelPressedIsSavedAndPressedAgainIsCleared() async throws {
    let page = try await opened(.levels)
    let (model, card) = (page.model, page.card)
    let block = try #require(page.open.blocks.first { !$0.isLocked && !$0.isGroup && $0.rows.first?.line != nil })
    let (row, cell) = (try #require(block.rows.first), model.cell(card.id, block.studentId))
    let level = try #require(row.line?.levels.first { !$0.isChosen })
    model.pick(level.key, on: row.rowId, for: cell)
    try await until { try await mark(model, cell).levels[row.rowId]?.level == Int(level.level) }
    model.pick(level.key, on: row.rowId, for: cell)
    try await until { try await mark(model, cell).levels[row.rowId] == nil }
    #expect(model.told?.words == Labels.scoreCleared)
    model.takeBack()
    try await until { try await mark(model, cell).levels[row.rowId] != nil }
  }

  // It goes to whom it was typed for, though another student has been picked since.
  @Test func aScoreStillBeingTypedIsSavedForItsStudent() async throws {
    let page = try await opened(.points)
    let (model, card) = (page.model, page.card)
    let students = page.open.blocks.filter { !$0.isLocked && !$0.isGroup }
    let (one, other) = (students[0], students[1])
    let (cell, was) = (model.cell(card.id, one.studentId), try await mark(model, model.cell(card.id, other.studentId)))
    let box = CardBox(cell: cell, what: .score(called: one.called))
    model.boxes.type("7", in: box, saved: one.score)
    model.pick(other.studentId)
    try await until { try await mark(model, cell).points == 7 }
    #expect(try await mark(model, model.cell(card.id, other.studentId)).points == was.points)
  }

  @Test func aScoreThatCannotBeOneIsNotSavedAndSaysWhy() async throws {
    let page = try await opened(.points)
    let (model, card) = (page.model, page.card)
    let one = try #require(page.open.blocks.first { !$0.isLocked && !$0.isGroup })
    let cell = model.cell(card.id, one.studentId)
    let was = try await mark(model, cell).points
    model.boxes.type("99999", in: CardBox(cell: cell, what: .score(called: one.called)), saved: one.score)
    await model.finish()
    #expect(try await mark(model, cell).points == was)
    #expect(model.told?.words.contains(one.called) == true && model.told?.change == nil)
  }

  @Test("C15: from Assignments › goes group by group, and one graded separately comes right after their group")
  func gradesGroupByGroup() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    model.gradeWaiting(try #require(model.cards.first { $0.id.rawValue == "sci8a21" }))
    try await until { model.grader != nil }
    let grader = try #require(model.grader)
    grader.go(through: try #require(grader.shown.show?.choices.first { $0.show == .all }))
    try await until { grader.place.show == .all && grader.stepping == 0 }
    // The groups come first.
    for _ in 0..<27 where grader.shown.group?.members.count ?? 0 < 2 {
      grader.step(\.previous)
      try await until { grader.stepping == 0 }
    }
    let member = try #require(grader.shown.group?.members.last?.studentId)
    #expect(member != grader.shown.cell.studentId)
    grader.separate(member, opens: false)
    try await until { grader.shown.group?.members.contains { $0.studentId == member && $0.isSeparate } == true }
    grader.step(\.next)
    try await until { grader.stepping == 0 }
    #expect(grader.shown.cell.studentId == member && grader.shown.group?.members.count ?? 0 <= 2)
  }

  // Cancel writes nothing. Only an answer does.
  @Test func aBulkFactorAsksBeforeItMovesGrades() async throws {
    let page = try await opened(.points)
    let (model, card) = (page.model, page.card)
    let bulk = BulkModel(model)
    await bulk.read()
    let line = { bulk.table?.rows.first { $0.id == card.id } }
    let was = try #require(line()?.factor)
    let next = was == "2" ? "3" : "2"
    bulk.change(card.id, .factor, to: next)
    try await until { model.asked != nil }
    await bulk.read()
    #expect(line()?.factor == was)
    let asked = try #require(model.asked)
    model.asked = nil
    await asked.yes()
    try await until {
      await bulk.read()
      return line()?.factor == next
    }
  }

  @Test func theFormMakesTheWorkThatWasFilledInAndStopsWithoutATitle() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let form = try #require(await NewAssessmentModel.open(classId, NewAssessmentModel.Asked(), desk))
    form.save(.create)
    try await until { form.shown.stopAt == "title" }
    #expect(!form.isDone)
    form.did(.title, "Lab 41")
    form.did(.category, try #require(form.shown.categories.last).id)
    form.score(by: "points")
    form.did(.points, "20")
    try await until { form.shown.title == "Lab 41" && form.shown.scoring.points == "20" }
    try await Task.sleep(for: .milliseconds(600))  // Two presses in half a second are one.
    form.save(.create)
    try await until { form.isDone }
    let model = AssignmentsModel(desk, classId)
    try await model.read()
    let made = try #require(model.cards.first { $0.title == "Lab 41" })
    #expect(made.chips.contains { $0.name == "20 Points" })
  }
}
