import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Grades given and returned from an open card on the Mac, and what a save of the form asks first.
@MainActor @Suite(.inTime)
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
    try await until { model.told?.words == Labels.scoreCleared }
    model.takeBack()
    try await until { try await mark(model, cell).levels[row.rowId] != nil }
  }

  // 0 and Delete on a row take its level off, also while the card shows its competencies in place of its rubric.
  @Test func aLevelIsClearedWithGradeByCompetenciesOn() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    let poster = Door.AssessmentId(rawValue: "sci8a3")
    model.change { rules, _ in
      try await rules.pressByCompetency(try await rules.openWork(poster, show: nil), id: poster)
    }
    try await until {
      try await model.read()
      return model.page?.asked.byCompetency.contains(poster) == true
    }
    let card = try #require(model.cards.first { $0.id == poster })
    await model.readGrading(card)
    let open = try #require(model.grading[poster])
    try #require(open.fills.isEmpty)
    let isOn = { (row: Rules.CardRow) in row.line?.levels.contains { $0.isChosen } == true }
    let block = try #require(open.blocks.first { !$0.isLocked && !$0.isGroup && $0.rows.contains(where: isOn) })
    let row = try #require(block.rows.first(where: isOn)).rowId
    model.clear(row, for: model.cell(poster, block.studentId))
    try await until {
      await model.readGrading(card)
      let now = model.grading[poster]?.blocks.first { $0.studentId == block.studentId }
      return now?.rows.first { $0.rowId == row }.map(isOn) == false
    }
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

  // Assess goes from the page at the press, and its boxes with it.
  @Test func aScoreStillBeingTypedIsSavedAsBulkEditIsPressed() async throws {
    let page = try await opened(.points)
    let (model, card) = (page.model, page.card)
    let one = try #require(page.open.blocks.first { !$0.isLocked && !$0.isGroup && $0.score != "7" })
    let cell = model.cell(card.id, one.studentId)
    model.boxes.type("7", in: CardBox(cell: cell, what: .score(called: one.called)), saved: one.score)
    model.choose(.bulk)
    try await until { try await mark(model, cell).points == 7 }
    try await until { model.view == .bulk }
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

  // What is changed next goes to every row that is ticked, so a tick is never lost. As on the page, each press reads.
  @Test func rowsTickedOneStraightAfterAnotherAreAllTicked() async throws {
    let page = try await opened(.points)
    let bulk = BulkModel(page.model)
    await bulk.read()
    let rows = try #require(bulk.table?.rows).prefix(3).map(\.id)
    var reads: [Task<Void, Never>] = []
    for id in rows {
      bulk.tick(id, true, isRun: false)
      reads.append(Task { await bulk.read() })
      await Task.yield()
    }
    for read in reads { await read.value }
    #expect(rows.count == 3 && bulk.table?.rows.filter(\.isTicked).map(\.id) == rows)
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

  // G20: ⌘Z does what the message's Undo does, and nothing once there is none.
  @Test func undoTakesBackAFilledRow() async throws {
    let page = try await opened(.levels)
    let (model, card) = (page.model, page.card)
    let block = try #require(page.open.blocks.first { !$0.isLocked && !$0.isGroup && $0.rows.count > 1 })
    let cell = model.cell(card.id, block.studentId)
    let was = try await mark(model, cell).levels
    let level = try #require(page.open.fills.first { fill in was.values.contains { $0.level != Int(fill.key) } })
    let window = PageInWindow(model.desk, showing: AssignmentsPage(model: model))
    defer { window.close() }
    try await window.shows(card.title)
    try await window.takeTheKeyboard()
    #expect(!window.undo())
    model.fill(cell, level.key)
    try await until { try await mark(model, cell).levels.values.allSatisfy { $0.level == Int(level.key) } }
    try await until { model.told?.change != nil }
    try await until { window.undo() }
    try await until { try await mark(model, cell).levels == was }
  }

  // H20 H21 H22: with one student picked, rubric work says what they still see, and a partner's draft is asked about.
  @Test func oneStudentsRubricWorkSaysWhatTheyStillSeeAndAsksAboutAPartner() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    let students = try await desk.door.readStudents(model.classId, order: .lastName)
    let (poster, pair) = (Door.AssessmentId(rawValue: "sci8a3"), Door.AssessmentId(rawValue: "sci8a21"))
    let alone = try #require(students.first)
    let partner = try #require(students.first { $0.id.rawValue == "st17" })
    for (id, student) in [(poster, alone.id), (pair, partner.id)] {
      model.change { rules, _ in
        try await rules.pickStudent(try await rules.openWork(id, show: nil), student: student)
      }
      try await until {
        try await model.read()
        return model.student == student
      }
      let card = try #require(model.cards.first { $0.id == id })
      await model.readGrading(card)
      let cell = model.cell(id, student)
      let row = try #require(model.grading[id]?.blocks.first?.rows.first)
      let next = try #require(row.line?.levels.first { !$0.isChosen })
      model.pick(next.key, on: row.rowId, for: cell)
      try await until {
        await model.readGrading(card)
        return model.grading[id]?.one?.canReturn == true
      }
      let open = try #require(model.grading[id])
      #expect(open.kind == .levels && open.blocks.allSatisfy { $0.returns == .off })
      if id == poster { #expect(open.one?.stillSees.contains("still sees the grade you returned") == true) }
      model.returnOne(id)
      if id == pair {
        try await until { model.asked != nil }
        let asked = try #require(model.asked)
        #expect(asked.question.message.contains("and"))
        model.asked = nil
        await asked.yes()
      }
      try await until {
        await model.readGrading(card)
        return model.grading[id]?.one?.canReturn == false
      }
      #expect(model.grading[id]?.one?.words.hasPrefix("Returned") == true)
    }
  }
}
