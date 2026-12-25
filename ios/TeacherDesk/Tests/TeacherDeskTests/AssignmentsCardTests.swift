import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// What an open card on the Mac saves besides levels and scores, read back from what is stored: a line for one student of
/// a group, a competency the rubric doesn't score, words taken from another's comment, and work attached.
@MainActor @Suite(.inTime, .serialized)
struct AssignmentsCardTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let sci8 = Door.ClassId(rawValue: "sci8")
  /// Two students' lab, on a rubric (shared/seed-data.js).
  private static let lab = Door.AssessmentId(rawValue: "sci8a21")
  private static let (one, other) = (Door.StudentId(rawValue: "st17"), Door.StudentId(rawValue: "st16"))
  /// The lab is given every competency of the class, and its rubric scores only some.
  private static let everyCompetency = """
    saveAssessments('sci8', getAssessments('sci8').map(a =>
      a.id === 'sci8a21' ? { ...a, tagIds: getAllTags('sci8').map(t => t.id) } : a))
    """

  private struct Opened {
    let model: AssignmentsModel
    let page: PageInWindow
    let block: Rules.WorkBlock
  }
  /// One of the class's cards, and blocks of it.
  private struct Found {
    let id: Door.AssessmentId
    let blocks: [Rules.WorkBlock]
  }

  /// The page with one card open, on one student. By a link, which brings the card into view: what is far down the page is
  /// not made until it is scrolled to.
  private func opened(
    _ id: Door.AssessmentId, on student: Door.StudentId, setUp: String? = nil
  ) async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(mac, setUp: setUp)
    desk.workLink = WorkLink(classId: Self.sci8, open: id, student: student)
    let model = AssignmentsModel(desk, Self.sci8)
    let page = PageInWindow(desk, showing: AssignmentsPage(model: model))
    try await TypingTurn.take(page.spoken.window)
    try await until { model.grading[id]?.blocks.count == 1 && model.student == student }
    let block = try #require(model.grading[id]?.blocks.first)
    try await page.shows(block.name)
    return Opened(model: model, page: page, block: block)
  }

  /// What is stored for a student on this work: each row's id, with one of its values.
  private func stored(
    _ what: String, _ student: Door.StudentId, _ id: Door.AssessmentId, _ desk: Desk
  ) async throws -> [String: String] {
    let answer = try await desk.door.engine.call(
      """
      Object.fromEntries((getScores('sci8')['\(student.rawValue)'] ?? [])
        .filter(s => s.assessmentId === '\(id.rawValue)' && s.\(what)).map(s => [s.tagId, String(s.\(what))]))
      """)
    return try JSONDecoder().decode([String: String].self, from: Data(try #require(answer).utf8))
  }

  @Test("G43: a line written for one student of a group is stored for them alone")
  func aLineForOneIsTheirsAlone() async throws {
    let at = try await opened(Self.lab, on: Self.one)
    let (model, page, block) = (at.model, at.page, at.block)
    defer { page.close() }
    let (row, line) = try #require(block.rows.lazy.compactMap { row in row.line.map { (row, $0) } }.first)
    let alone = try #require(line.alone.first { $0.studentId == Self.one })
    try #require(alone.comment.text.isEmpty && line.alone.contains { $0.studentId == Self.other })
    let was = try await stored("critNote", Self.other, Self.lab, model.desk)
    try page.spoken.press(try #require(line.comments.first).spoken)
    try await until { page.spoken.canPress(alone.called) }
    try page.spoken.press(alone.called)
    try await until { page.box(alone.comment.spoken) != nil }
    page.type("Speak up.", in: alone.comment.spoken)
    await model.finish()
    #expect(try await stored("critOwn", Self.one, Self.lab, model.desk)[row.rowId.rawValue] == "Speak up.")
    #expect(try await stored("critOwn", Self.other, Self.lab, model.desk)[row.rowId.rawValue] == nil)
    #expect(try await stored("critNote", Self.other, Self.lab, model.desk) == was)
  }

  @Test("G41: a competency the rubric doesn't score takes a level for the whole group, and 0 clears only it")
  func aCompetencyNotInTheRubricIsGraded() async throws {
    let at = try await opened(Self.lab, on: Self.one, setUp: Self.everyCompetency)
    let (model, page, block) = (at.model, at.page, at.block)
    defer { page.close() }
    let row = try #require(block.extra.first)
    let line = try #require(row.line)
    let was = try await stored("score", Self.other, Self.lab, model.desk)
    try #require(was[row.rowId.rawValue] == nil)
    func give(_ key: String, _ code: UInt16) async throws {
      try await until {
        page.focus(line.spoken)
        return model.keyboard?.at == .row(line.studentId, row.rowId)
      }
      try page.key(key, code)
    }
    try await give("3", 20)
    for student in [Self.one, Self.other] {
      try await until { try await stored("score", student, Self.lab, model.desk)[row.rowId.rawValue] == "3" }
    }
    try await give("0", 29)
    try await until { try await stored("score", Self.one, Self.lab, model.desk)[row.rowId.rawValue] == nil }
    #expect(try await stored("score", Self.other, Self.lab, model.desk) == was)
  }

  @Test("A level pressed as Grade by Competencies is turned off is still the competency's on screen, and is saved")
  func aPressWhileTheCardTurnsBackIsSaved() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, Self.sci8)
    try await model.read()
    // With no page up, the card stays as it was last read.
    for card in model.cards where !card.isDraft {
      model.change { try await $0.pressByCompetency(try await $0.openCard($1, id: card.id), id: card.id) }
      try await model.read()
      await model.readGrading(card.id)
      let open = model.grading[card.id]
      let block = open?.blocks.first { !$0.isLocked && !$0.isGroup && $0.rows.first?.line != nil }
      model.change { try await $0.pressByCompetency($1, id: card.id) }
      try await model.read()
      try #require(model.page?.asked.byCompetency.isEmpty == true)
      guard let open, open.kind == .levels, open.fills.isEmpty, let block else { continue }
      let row = block.rows[0]
      let level = try #require(row.line?.levels.first { !$0.isChosen })
      let was = try await stored("score", block.studentId, card.id, desk)
      model.pick(level.key, on: row.rowId, for: model.cell(card.id, block.studentId))
      await model.finish()
      let now = try await stored("score", block.studentId, card.id, desk)
      #expect(now != was && now.contains { was[$0] != $1 && $1 == String(Int(level.key)) })
      return
    }
    Issue.record("No card is graded by competency")
  }

  @Test("Words taken from another student's comment are saved for the student whose box they are in")
  func anOfferIsSaved() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, Self.sci8)
    try await model.read()
    // Two students graded by themselves on one rubric, the second with nothing written on its first criterion.
    var found: Found?
    for card in model.cards where !card.isDraft && found == nil {
      let asked = try #require(model.ask)
      let open = try await model.rules.readOpenCard(Self.sci8, assessmentId: card.id, asked: asked, shown: nil)
      let blocks = (open?.blocks ?? []).filter {
        !$0.isGroup && !$0.isLocked && $0.rows.first?.line?.comments.first?.isPrinted == true
      }
      if let to = blocks.first(where: { $0.rows[0].line?.comments[0].text == "" }),
        let from = blocks.first(where: { $0.studentId != to.studentId })
      {
        found = Found(id: card.id, blocks: [from, to])
      }
    }
    let at = try #require(found)
    let (id, from, to) = (at.id, at.blocks[0], at.blocks[1])
    let row = to.rows[0].rowId
    _ = try await model.rules.cardRowCommentLeft(
      model.cell(id, from.studentId), rowId: row, which: .comment, text: "Label both axes next time.")
    let offer = try #require(try await model.rules.sameAs(model.cell(id, to.studentId), rowId: row).first)
    desk.workLink = WorkLink(classId: Self.sci8, open: id, student: to.studentId)
    let linked = AssignmentsModel(desk, Self.sci8)
    let page = PageInWindow(desk, showing: AssignmentsPage(model: linked))
    defer { page.close() }
    try await TypingTurn.take(page.spoken.window)
    try await until { linked.grading[id]?.blocks.first?.studentId == to.studentId }
    let comment = try #require(to.rows[0].line?.comments.first).spoken
    // A press as the card is still being drawn can open nothing: it is pressed again, as a teacher would.
    for _ in 0..<10 where page.box(comment) == nil {
      try await until { page.spoken.canPress(comment) }
      try page.spoken.press(comment)
      try await Task.sleep(for: .milliseconds(500))
    }
    let name = "\(offer.who): \(offer.text)"
    try await until { page.isIn(comment) && page.spoken.canPress(name) }
    try page.spoken.press(name)
    try await until { try await stored("critNote", to.studentId, id, desk)[row.rawValue] == offer.text }
  }

  @Test("A link and a photo attached from a card go in as that student's work")
  func workIsAttached() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, Self.sci8)
    try await model.read()
    var found: Found?
    for card in model.cards where !card.isDraft && found == nil {
      let asked = try #require(model.ask)
      let open = try await model.rules.readOpenCard(Self.sci8, assessmentId: card.id, asked: asked, shown: nil)
      let blocks = (open?.blocks ?? []).filter { $0.work == .attach }
      if open?.takesLinks == true, blocks.count > 2 { found = Found(id: card.id, blocks: blocks) }
    }
    let at = try #require(found)
    let (id, blocks) = (at.id, at.blocks)
    func sent(_ place: Int) async throws -> String {
      let student = blocks[place].studentId.rawValue
      return try await desk.door.engine.call(
        "JSON.stringify(getStudentSubmission('sci8', '\(student)', '\(id.rawValue)') ?? null)") ?? ""
    }
    let nothing = try await sent(2)
    #expect(await !model.attach("not a page", named: "", to: model.cell(id, blocks[0].studentId)).isEmpty)
    #expect(try await sent(0) == nothing)
    #expect(
      await model.attach("https://example.com/slides", named: "Slides", to: model.cell(id, blocks[0].studentId)) == "")
    #expect(try await sent(0).contains("example.com/slides"))

    let photo = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).png")
    defer { try? FileManager.default.removeItem(at: photo) }
    let drawn = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: 40, pixelsHigh: 60, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
      isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
    try try #require(drawn?.representation(using: .png, properties: [:])).write(to: photo)
    await model.attach([photo], to: model.cell(id, blocks[1].studentId))
    #expect(model.told == nil)
    #expect(try await sent(1) != nothing)
    #expect(try await sent(2) == nothing)
  }
}
