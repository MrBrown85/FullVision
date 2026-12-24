import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Group work on the Mac: who each level and comment is saved for.
extension GraderTests {
  private static let row = Door.RowId(rawValue: "crit_sci8_lab_inquiry")
  /// The pair's first row is graded for each of them.
  static let eachStudent = """
    saveAssessments('sci8', getAssessments('sci8').map(a =>
      a.id === 'sci8a21' ? { ...a, eachStudent: ['crit_sci8_lab_inquiry'] } : a))
    """

  private func pair(_ page: GraderInWindow) throws -> (one: Int, other: Int) {
    let rows = page.grid.shown.sheet.rows.map(\.student.id.rawValue)
    return (try #require(rows.firstIndex(of: "st17")), try #require(rows.firstIndex(of: "st16")))
  }

  @Test("P13 P14 T8: a level or a comment on a student's line is theirs alone, and the other rows go to the group")
  func gradesRowByRow() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.eachStudent)
    defer { page.close() }
    let (one, other) = try pair(page)
    let grader = try await page.open(one, "sci8a21")
    let was = try await page.saved(other, "sci8a21").levels[Self.row]
    let student = try page.at(one, "sci8a21").cell.studentId
    let line = Grader.Focus.line(Self.row, student)
    grader.focus = line
    try await page.settle()
    try page.press(was?.level == 1 ? "2" : "1")
    let given = was?.level == 1 ? 2 : 1
    try await until { try await page.saved(one, "sci8a21").levels[Self.row]?.level == given }
    #expect(try await page.saved(other, "sci8a21").levels[Self.row] == was && grader.focus == line)
    // The pair's own row.
    let shared = try #require(grader.shown.cards.first { $0.own?.isEach == false })
    grader.focus = .card(shared.rowId)
    try await page.settle()
    try page.press("2")
    for row in [one, other] {
      try await until { try await page.saved(row, "sci8a21").levels[shared.rowId]?.level == 2 }
    }
    // A comment under their own name.
    let card = try #require(grader.card(Self.row))
    grader.comment(on: card)
    try await until { grader.editor != nil && grader.isInComment }
    guard case .box(.row(_, _, let whose?)) = grader.focus else { throw CancellationError() }
    try page.press("O", "k")
    try await until { grader.typed?.text == "Ok" }
    grader.leave()
    try await until { grader.typed == nil }
    let lines = try #require(grader.card(Self.row)?.own).lines
    for line in lines { #expect(line.card.hasWords == (line.studentId == whose), "\(line.name)") }
  }

  @Test("P7 P10 P11: one graded separately keeps the group's grade, later changes pass them by, and going back asks")
  func gradesOneSeparately() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (one, other) = try pair(page)
    let grader = try await page.open(one, "sci8a21")
    let row = try #require(grader.shown.cards.first).rowId
    try page.press("2")
    try await until { try await page.saved(other, "sci8a21").levels[row]?.level == 2 }
    let student = try page.at(other, "sci8a21").cell.studentId
    grader.separate(student, opens: false)
    try await until { grader.shown.group?.members.first { $0.studentId == student }?.isSeparate == true }
    #expect(try await page.saved(other, "sci8a21").levels[row]?.level == 2)
    try page.press("3")
    try await until { try await page.saved(one, "sci8a21").levels[row]?.level == 3 }
    #expect(try await page.saved(other, "sci8a21").levels[row]?.level == 2)
    grader.rejoin(student)
    try await until { page.question?.words.contains("\(Rules.GraderLabels.backToGroup)?") == true }
    #expect(try await page.saved(other, "sci8a21").levels[row]?.level == 2)
    try #require(page.question).press(Rules.GraderLabels.backToGroup)
    try await until { try await page.saved(other, "sci8a21").levels[row]?.level == 3 }
    try await until { grader.told?.change != nil }
    grader.takeBack(try #require(grader.told?.change))
    try await until { try await page.saved(other, "sci8a21").levels[row]?.level == 2 }
  }

  @Test("P19: on a row graded for each, a tick is the chosen member's, and the Checklist button counts theirs")
  func countsAMembersTicks() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.eachStudent)
    defer { page.close() }
    let grader = try await page.open(try pair(page).one, "sci8a21")
    let lines = try #require(grader.card(Self.row)?.own).lines
    let counts = { grader.card(Self.row)?.checklist?.spoken ?? "" }
    var said: [String] = []
    for (line, ticks) in zip(lines, [1, 0]) {
      try page.spoken.press(line.spoken)
      try await until { grader.card(Self.row)?.own?.lines.first { $0.isShown }?.studentId == line.studentId }
      let checks = grader.card(Self.row)?.own?.lines.first { $0.isShown }?.card.levels.flatMap(\.checks) ?? []
      for check in checks.prefix(ticks) { grader.tick(check, on: Self.row, for: grader.cell(of: line.studentId)) }
      try await page.settle()
      let theirs = grader.card(Self.row)?.own?.lines.first { $0.studentId == line.studentId }?.card.checklist?.text
      #expect(grader.card(Self.row)?.checklist?.text == theirs)
      try await until { page.spoken.words.contains(counts()) }
      said.append(counts())
    }
    #expect(said.count == 2 && said[0] != said[1])
  }
}
