import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// What the Dashboard's middle row and its students save, and whom they lead to (docs/plans/dashboard-parity.md).
@MainActor
struct DashboardSavesTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func row(_ desk: Desk) async throws -> RowModel {
    let page = DashboardModel(desk, try #require(desk.classId))
    try await page.read()
    let row = RowModel(page)
    row.room = RowModel.Room(windowHeight: 800, top: 180, width: 1150, isStacked: false)
    await row.read(row.asked)
    return row
  }

  // Y9 and X4: a press on a card's flag saves it, and Flagged then has that student.
  @Test func aFlagIsSavedAndCounted() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.dashboard))
    defer { page.close() }
    let (door, classId) = (page.desk.door, try #require(page.desk.classId))
    let students = try await door.readStudents(classId, order: .lastName)
    let one = try #require(students.first { !$0.flagged })
    try await page.shows("\(Labels.flag): \(one.name)")
    try page.spoken.press("\(Labels.flag): \(one.name)")
    try await page.shows("\(Labels.unflag): \(one.name)")
    #expect(try await door.readStudents(classId, order: .lastName).first { $0.id == one.id }?.flagged == true)
    page.desk.dashboard.picks.isFlaggedOnly = true
    let shown = try await door.rules.readStudentCards(classId, search: "", show: "flagged", sort: "last-asc").cards
    let gone = try #require(students.first { student in !shown.contains { $0.id == student.id } })
    try await until { !page.has("\(Labels.flag): \(gone.name)") }
    try await page.shows("\(Labels.unflag): \(one.name)")
  }

  // L10 and G11: work handed in on paper takes the student out of Not In, and is there to grade.
  @Test func handedInOnPaperIsSaved() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let row = try await row(desk)
    let inbox = try #require(row.shown?.inbox)
    let stack = try #require(inbox.view.stacks.first { !$0.isQuiz })
    row.open(stack.assessmentId)
    await row.read(row.asked)
    let opened = try #require(row.shown?.inbox?.opened)
    let one = try #require(opened.notIn.first)
    row.markOnPaper(one.id, on: stack.assessmentId)
    try await until {
      await row.read(row.asked)
      return row.shown?.inbox?.opened?.notIn.contains { $0.id == one.id } == false
    }
    #expect(row.shown?.inbox?.opened?.pages.count == opened.pages.count + 1)
  }

  // Grader's C17, C18 and C21: a run begun at the Inbox's last stack goes round to the first, and back again.
  @Test func gradingGoesOnThroughTheInbox() async throws {
    let row = try await row(try await PageInWindow.demoDesk(mac))
    let stacks = try #require(row.shown?.inbox).view.stacks.filter { !$0.isQuiz }
    let (first, last) = (try #require(stacks.first), try #require(stacks.last))
    try #require(first.assessmentId != last.assessmentId)
    row.grade(last.sheet.studentId, in: last.assessmentId)
    try await until { row.page.grading != nil }
    let grader = try #require(row.page.grading)
    #expect(grader.place.assessmentId == last.assessmentId)
    for _ in grader.place.order where grader.shown.bar.next.piece == nil {
      let was = grader.place.studentId
      grader.step(\.next)
      try await until { grader.place.studentId != was }
    }
    #expect(grader.shown.bar.next.piece == first.assessmentId)
    #expect(grader.shown.bar.next.label.contains(first.title))
    let left = try #require(grader.place.opened)
    grader.step(\.next)
    try await until { grader.place.assessmentId == first.assessmentId }
    grader.step(\.previous)
    try await until { grader.place.assessmentId == last.assessmentId }
    #expect(grader.place.opened == left)  // the same grade, whichever of its group it names
  }

  // A name on Roll Call opens the Grader, though it is in no run.
  @Test func aNameOnRollCallOpensTheGrader() async throws {
    let row = try await row(try await PageInWindow.demoDesk(mac))
    let stack = try #require(row.shown?.inbox?.view.stacks.first { !$0.isQuiz })
    row.gradeFromRoll(stack.sheet.studentId, on: stack.assessmentId)
    try await until { row.page.grading != nil }
    #expect(row.page.grading?.place.studentId == stack.sheet.studentId)
    #expect(row.page.grading?.place.run == nil)
  }

  // H2: a pile is returned only once the question is answered.
  @Test func aPileIsReturnedOnlyOnYes() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let row = try await row(desk)
    let pile = try #require(row.shown?.inbox?.view.piles.first)
    func waiting() async -> Bool {
      await row.read(row.asked)
      return row.shown?.inbox?.view.piles.contains { $0.assessmentId == pile.assessmentId } == true
    }
    row.page.giveBack(pile.assessmentId)
    try await until { row.page.asked != nil }
    #expect(await waiting())
    await row.page.asked?.yes()
    try await until { await !waiting() }
  }

  // T8: the students at a level go from the screen once nobody is there. An old list would name the wrong students.
  @Test func theListAtALevelClosesOnceItIsEmpty() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (door, classId) = (desk.door, try #require(desk.classId))
    let line = try #require(try await door.rules.readCompetenciesTile(classId).folders.first?.rows.first)
    let tick = try #require(line.ticks.first { $0.level > 0 })
    let list = try #require(
      try await door.rules.readLevelList(classId, competencyId: line.id, level: "\(Int(tick.level))"))
    var isClosed = false
    let part = LevelListPart(row: line, tick: tick, page: DashboardModel(desk, classId)) { isClosed = true }
    let page = PageInWindow(desk, showing: part)
    defer { page.close() }
    try await page.shows(list.title)
    _ = try await door.engine.call("void (FullVisionRules.readLevelList = () => null)")
    let student = try #require(try await door.readStudents(classId, order: .lastName).first)
    try await door.setFlagged(classId, studentId: student.id, flagged: !student.flagged)
    try await until { isClosed }
  }

  // T4: the list at one level opens the Gradebook on those students and that competency alone.
  @Test func aLevelOpensTheGradebookOnOnlyThoseStudents() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let rules = desk.door.rules
    let line = try #require(try await rules.readCompetenciesTile(classId).folders.first?.rows.first)
    let tick = try #require(line.ticks.first { $0.level > 0 })
    let list = try #require(
      try await rules.readLevelList(classId, competencyId: line.id, level: "\(Int(tick.level))"))
    #expect(Set(list.students.map(\.id)) == Set(line.ticks.filter { $0.level == tick.level }.map(\.studentId)))
    let page = DashboardModel(desk, classId)
    page.openGradebook(on: line.id, students: list.students.map(\.id))
    let gradebook = GradebookModel(desk)
    gradebook.room = 1200
    await gradebook.read()
    #expect(Set(gradebook.sheet?.rows.map(\.student.id) ?? []) == Set(list.students.map(\.id)))
    #expect(gradebook.sheet?.pieces.count == Int(line.count))
  }
}
