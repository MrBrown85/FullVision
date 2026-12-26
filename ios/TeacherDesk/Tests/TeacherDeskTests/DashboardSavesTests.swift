import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// What the Dashboard's middle row and its students save, and whom they lead to (docs/plans/dashboard-parity.md).
@MainActor @Suite(.inTime)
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

  // Y9: a press on a card's flag saves it.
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

  // T4: the list at one level has the students who are at it, and no others.
  @Test func aLevelsListIsTheStudentsAtIt() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let rules = desk.door.rules
    let line = try #require(try await rules.readCompetenciesTile(classId).folders.first?.rows.first)
    let tick = try #require(line.ticks.first { $0.level > 0 })
    let list = try #require(
      try await rules.readLevelList(classId, competencyId: line.id, level: "\(Int(tick.level))"))
    #expect(Set(list.students.map(\.id)) == Set(line.ticks.filter { $0.level == tick.level }.map(\.studentId)))
  }
}
