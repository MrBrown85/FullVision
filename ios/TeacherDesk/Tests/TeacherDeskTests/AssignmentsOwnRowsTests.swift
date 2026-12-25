import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What is saved for one student alone in a group's block, and on a competency the work's rubric doesn't score, on the
/// Mac's Assignments page. Each is pressed and typed in the page, and read back from what was stored.
@MainActor @Suite(.serialized)
struct AssignmentsOwnRowsTests {
  private typealias Labels = Rules.AssignmentsLabels
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private struct Opened {
    let model: AssignmentsModel
    let page: PageInWindow
    let id: Door.AssessmentId
  }

  /// The page with this card open for one student, and the first of its rows with the keyboard.
  private func opened(_ work: String, for student: String, setUp: String? = nil) async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(mac, setUp: setUp)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    let id = Door.AssessmentId(rawValue: work)
    model.change { rules, _ in
      try await rules.pickStudent(
        try await rules.openWork(id, show: nil), student: Door.StudentId(rawValue: student))
    }
    let page = PageInWindow(desk, showing: AssignmentsPage(model: model))
    try await TypingTurn.take(page.spoken.window)
    try await until { model.student != nil && model.grading[id]?.blocks.first?.rows.isEmpty == false }
    return Opened(model: model, page: page, id: id)
  }

  /// As it is stored now, by a read of its own.
  private func block(_ at: Opened) async throws -> Rules.WorkBlock {
    let asked = try #require(at.model.page?.asked)
    let open = try await at.model.desk.door.rules.readOpenCard(
      at.model.classId, assessmentId: at.id, asked: asked, shown: nil)
    return try #require(open?.blocks.first)
  }

  // Colin, Dec 23 2026: a line for one student is on their sheet and page only, never on a partner's.
  @Test func aLineForOneStudentIsSavedForThemAndNobodyElseInTheGroup() async throws {
    let at = try await opened("sci8a21", for: "st17")
    defer { at.page.close() }
    let before = try await block(at)
    let row = try #require(before.rows.first)
    let line = try #require(row.line)
    #expect(before.isGroup && line.alone.count == 2 && line.alone.allSatisfy(\.text.isEmpty))
    let (one, other) = (line.alone[0], line.alone[1])
    try await until { at.page.spoken.canPress(line.comments[0].spoken) }
    try at.page.spoken.press(line.comments[0].spoken)
    try await until { at.page.spoken.canPress(one.tip) }
    try at.page.spoken.press(one.tip)
    try await at.page.shows(one.spoken)
    try await until { at.page.box(one.spoken) != nil }
    at.page.type("Measured every angle.", in: one.spoken)
    try at.page.key("\r", 36)
    try await until { try await block(at).rows.first?.line?.alone.contains { !$0.text.isEmpty } == true }
    let after = try #require(try await block(at).rows.first?.line)
    #expect(after.alone.first { $0.studentId == one.studentId }?.text == "Measured every angle.")
    #expect(after.alone.first { $0.studentId == other.studentId }?.text.isEmpty == true)
    #expect(after.comments.map(\.text) == line.comments.map(\.text))
  }

  @Test func aCompetencyTheRubricDoesNotScoreIsGivenALevelOfItsOwn() async throws {
    let every = """
      saveAssessments('sci8', getAssessments('sci8').map(a => a.id === 'sci8a3'
        ? { ...a, tagIds: [...new Set([...a.tagIds, ...getAllTags('sci8').map(tag => tag.id)])] } : a))
      """
    let at = try await opened("sci8a3", for: "st1", setUp: every)
    defer { at.page.close() }
    let before = try await block(at)
    let row = try #require(before.extra.first)
    let line = try #require(row.line)
    #expect(!line.levels.contains(where: \.isChosen))
    try await until {
      at.page.focus(line.spoken)
      return at.model.keyboard?.at == .row(line.studentId, row.rowId)
    }
    try at.page.key("3", 20)
    try await until { try await block(at).extra.first?.line?.levels.contains(where: \.isChosen) == true }
    let after = try await block(at)
    #expect(after.extra.first?.line?.levels.first(where: \.isChosen)?.level == 3)
    // The others, and the rubric's own rows, are as they were.
    #expect(after.extra.dropFirst().allSatisfy { $0.line?.levels.contains(where: \.isChosen) != true })
    let levels = { (block: Rules.WorkBlock) in block.rows.map { $0.line?.levels.first(where: \.isChosen)?.key } }
    #expect(levels(after) == levels(before))
    try await until {
      at.page.focus(line.spoken)
      return at.model.keyboard?.at == .row(line.studentId, row.rowId)
    }
    try at.page.key("0", 29)
    try await until { try await block(at).extra.first?.line?.levels.contains(where: \.isChosen) == false }
  }
}
