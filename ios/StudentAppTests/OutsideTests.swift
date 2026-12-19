import Foundation
import Testing
import UserNotifications

@testable import StudentApp

@MainActor @Suite struct OutsideTests {
  private let today = Day("2026-12-19")!

  @Test func theWidgetsGetWorkStillToHandInAndNothingHandedIn() throws {
    let page = try #require(try DemoClass.pages(.both, revising: true, today: today).first)
    let glance = Outside.glance(page) { _ in false }
    let handedIn = page.toDo.filter { page.group(of: $0) == .handedIn }.map(\.id)
    #expect(!glance.items.isEmpty && glance.items.allSatisfy { !handedIn.contains($0.id) })
    #expect(Glance.sorted(glance.items).first?.kind == .revise)
    #expect(glance.items.contains { $0.kind == .missing })
    #expect(Glance.toDo(glance.items, on: today.date).count == page.toDoCount)
  }

  @Test func aReminderComesAt4ThePreviousAfternoonAndNeverForMissingOrThePast() throws {
    let due = Day("2026-12-23")!.date
    let glance = Glance(
      enrollment: "e", course: "Science 8",
      items: [
        .init(id: "a", title: "Proposal", kind: .due, due: due, enrollment: "e"),
        .init(id: "b", title: "Quick Check", kind: .missing, due: due, enrollment: "e"),
        .init(id: "c", title: "Lab", kind: .revise, due: Day("2026-12-22")!.date, enrollment: "e"),
        .init(id: "d", title: "Old", kind: .due, due: Day("2026-12-10")!.date, enrollment: "e"),
      ])
    let asked = Outside.reminders(glance, now: today.date)
    #expect(asked.map(\.identifier) == ["due.e.c", "due.e.a"])
    #expect(asked.map(\.content.title) == ["Revision Due Tomorrow", "Due Tomorrow"])
    #expect(asked.last?.content.body == "Proposal · Science 8")
    let when = try #require((asked.last?.trigger as? UNCalendarNotificationTrigger)?.dateComponents)
    #expect((when.day, when.hour, when.minute) == (22, 16, 0))
  }

  @Test func eachClassIsKeptAndSignOutTakesThemAll() {
    let folder = URL.temporaryDirectory.appending(path: "Glance-" + UUID().uuidString)
    let item = Glance.Item(id: "a", title: "Lab", kind: .missing, due: nil, enrollment: "e")
    Glance(enrollment: "e", course: "Science 8", items: [item]).write(to: folder)
    Glance(enrollment: "f", course: "Humanities 8", items: []).write(to: folder)
    let outside = Outside(folder: folder)
    #expect(Glance.all(in: folder).count == 2 && outside.count() == 1)
    outside.forget()
    #expect(Glance.all(in: folder).isEmpty)
  }
}
