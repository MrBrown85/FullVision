import Foundation
import FullVisionKit
import StudentAPI
import Testing

@testable import StudentApp

@MainActor @Suite struct AssignmentGroupsTests {
  private let today = Day("2026-12-19")!

  @Test func toDoRunsFromRevisionsDownToHandedInAndNothingIsLeftOut() throws {
    let page = try #require(try DemoClass.pages(.both, revising: true, today: today).first)
    let groups = page.groups(comingUp: false)
    #expect(groups.first?.kind == .revise && groups.map(\.kind).contains(.missing))
    let order: [AssignmentGroup] = [.revise, .missing, .notIn, .today, .noDate, .handedIn]
    #expect(groups.map(\.kind) == order.filter { kind in groups.contains { $0.kind == kind } })
    #expect(groups.flatMap(\.pieces).map(\.id).sorted() == page.toDo.map(\.id).sorted())
    let later = page.groups(comingUp: true)
    #expect(later.flatMap(\.pieces).map(\.id).sorted() == page.comingUp.map(\.id).sorted())
    #expect(page.hasMissing)
  }

  @Test func comingUpIsByWeekAndAQuizSentWaitsWithHandedIn() throws {
    let page = try #require(try DemoClass.pages(.both, today: today).first)
    let piece = try #require(page.comingUp.first)
    let week = Calendar.current.dateInterval(of: .weekOfYear, for: today.date)!
    let due = try #require(piece.due)
    let expected: AssignmentGroup =
      due.date < week.end ? .thisWeek : due.date < week.end.addingTimeInterval(7 * 86_400) ? .nextWeek : .later
    #expect(page.group(of: piece) == expected)
    #expect(page.group(of: piece, waiting: true) == .handedIn)
  }

  @Test func searchFindsByTitleOrUnitAcrossBothTabs() throws {
    let page = try #require(try DemoClass.pages(.both, revising: true, today: today).first)
    #expect(page.found("microscope").map(\.title) == ["Cell Microscope Lab"])
    #expect(page.found("  ").isEmpty)
    #expect(page.found("body systems").count >= 1)
  }
}
