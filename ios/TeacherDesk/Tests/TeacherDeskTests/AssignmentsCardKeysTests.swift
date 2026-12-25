import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Grades given by the keyboard in an open card on the Mac's Assignments page, read back from what was saved
/// (docs/plans/assignments-parity.md, G and H).
@MainActor @Suite(.serialized)
struct AssignmentsCardKeysTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private struct Opened {
    let model: AssignmentsModel
    let page: PageInWindow
    let id: Door.AssessmentId
    /// The first students who can be graded by themselves, in the card's order.
    let blocks: [Rules.WorkBlock]

    @MainActor func mark(_ at: Int) async throws -> Door.Mark {
      try await model.desk.door.readMark(model.cell(id, blocks[at].studentId))
    }
    @MainActor func score(_ at: Int) -> CardFocus {
      .box(CardBox(cell: model.cell(id, blocks[at].studentId), what: .score(called: blocks[at].called)))
    }
  }

  private func opened(_ kind: Door.Scoring) async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    for card in model.cards where !card.isDraft {
      let asked = try #require(model.ask)
      let open = try await desk.door.rules.readOpenCard(model.classId, assessmentId: card.id, asked: asked, shown: nil)
      let blocks = open?.blocks.prefix { !$0.isLocked && !$0.isGroup } ?? []
      guard open?.kind == kind, blocks.count > 3 else { continue }
      // One student's rows are quick to read. Going down the class takes all of it.
      let one = kind == .levels ? blocks.first?.studentId : nil
      model.change { rules, _ in
        try await rules.pickStudent(try await rules.openWork(card.id, show: nil), student: one)
      }
      let page = PageInWindow(desk, showing: AssignmentsPage(model: model))
      try await TypingTurn.take(page.spoken.window)
      try await until { model.grading[card.id] != nil && model.student == one }
      try await page.shows(blocks[0].name)
      return Opened(model: model, page: page, id: card.id, blocks: Array(blocks))
    }
    throw CancellationError()
  }

  @Test("G10 G11: Return saves a score and goes down, Escape puts it back, and L, E and N set a status")
  func scoresAreTypedDownTheCard() async throws {
    let at = try await opened(.points)
    defer { at.page.close() }
    let box = { (place: Int) in "Score for \(at.blocks[place].name)" }
    try await until { at.page.box(box(0)) != nil }
    let second = try await at.mark(1)
    at.page.type("7", in: box(0))
    try at.page.key("\r", 36)
    try await until { at.model.keyboard?.at == at.score(1) }
    try await until { try await at.mark(0).points == 7 }
    at.page.type("3", in: box(1))
    try at.page.key("\u{1B}", 53)
    try await until { at.model.keyboard == nil }
    try await Task.sleep(for: .milliseconds(300))
    #expect(try await at.mark(1).points == second.points)
    at.page.type("l", in: box(1))
    try await until { try await at.mark(1).status == .late }
    #expect(try await at.mark(1).points == second.points)
    at.page.type("e", in: box(1))
    try await until {
      let isExcused = try await at.mark(1).status == .excused
      return isExcused && at.model.keyboard?.at == at.score(2)
    }
    at.page.type("n", in: box(2))
    try await until { try await at.mark(2).status == .missing }
  }

  @Test("G16: C and I on a row mark it and go down")
  func completeIsMarkedByKey() async throws {
    let at = try await opened(.complete)
    defer { at.page.close() }
    let row = { (place: Int) in CardFocus.row(at.blocks[place].studentId, nil) }
    try await until(tries: 5000) {
      at.page.focus(at.blocks[0].name)
      return at.model.keyboard?.at == row(0)
    }
    try at.page.key("i", 34)
    try await until { at.model.keyboard?.at == row(1) }
    try at.page.key("c", 8)
    try await until { at.model.keyboard?.at == row(2) }
    try await until {
      let marks = (try await at.mark(0), try await at.mark(1))
      return marks.0.complete == false && marks.1.complete == true
    }
  }

  @Test("G24 G28 H15: 1 to 4 give a level and go down, 0 clears, and a comment still being typed goes with Return")
  func levelsAreGivenByKeyAndACommentIsKept() async throws {
    let at = try await opened(.levels)
    defer { at.page.close() }
    let (model, page, block) = (at.model, at.page, at.blocks[0])
    try #require(block.rows.count > 1)
    let spoken = try #require(block.rows[0].line?.spoken)
    let place = { (row: Int) in CardFocus.row(block.studentId, block.rows[row].rowId) }
    try await until {
      page.focus(spoken)
      return model.keyboard?.at == place(0)
    }
    try page.key("2", 19)
    try await until { model.keyboard?.at == place(1) }
    try page.key("4", 21)
    try await until {
      let levels = try await at.mark(0).levels
      return levels[block.rows[0].rowId]?.level == 2 && levels[block.rows[1].rowId]?.level == 4
    }
    try await until {
      page.focus(spoken)
      return model.keyboard?.at == place(0)
    }
    try page.key("0", 29)
    try await until { try await at.mark(0).levels[block.rows[0].rowId] == nil }

    let comment = "Overall comment, \(block.name)"
    page.type("Clear steps.", in: comment)
    try await until { try await at.mark(0).comment == "Clear steps." }  // Typing has rested.
    page.type("Clear steps, well drawn.", in: comment)
    model.returnOne(at.id)
    try await until { try await at.mark(0).comment == "Clear steps, well drawn." }
    try await until { model.grading[at.id]?.one?.words.hasPrefix("Returned") == true }
  }
}
