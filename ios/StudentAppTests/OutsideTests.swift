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
    let asked = Reminding().reminders(glance, now: today.date)
    #expect(asked.map(\.identifier) == ["due.e.c", "due.e.a"])
    #expect(asked.map(\.content.title) == ["Revision Due Tomorrow", "Due Tomorrow"])
    #expect(asked.last?.content.body == "Proposal · Science 8")
    let when = try #require((asked.last?.trigger as? UNCalendarNotificationTrigger)?.dateComponents)
    #expect((when.day, when.hour, when.minute) == (22, 16, 0))
  }

  @Test func theStudentChoosesWhenAndWhichClasses() throws {
    let glance = Glance(
      enrollment: "e", course: "Science 8",
      items: [.init(id: "a", title: "Proposal", kind: .due, due: Day("2026-12-23")!.date, enrollment: "e")])
    let choices = Reminding(dayBefore: 19 * 60 + 15, morningOf: 7 * 60 + 30)
    let asked = choices.reminders(glance, now: today.date)
    #expect(asked.map(\.identifier) == ["due.e.a", "today.e.a"])
    #expect(asked.map(\.content.title) == ["Due Tomorrow", "Due Today"])
    let times = asked.compactMap { ($0.trigger as? UNCalendarNotificationTrigger)?.dateComponents }
    #expect(times.map { [$0.day, $0.hour, $0.minute] } == [[22, 19, 15], [23, 7, 30]])
    #expect(Reminding(dayBefore: nil).reminders(glance, now: today.date).isEmpty)
    #expect(Reminding(quiet: ["e"]).reminders(glance, now: today.date).isEmpty)
  }

  @Test func aNoticeOnlyForWhatIsNewSinceLastTime() {
    let back = Glance.Back(id: "p", title: "Cell Lab", enrollment: "e")
    let news = Glance.News(id: "n", body: "Bring goggles.", at: nil, new: true, photo: false)
    var before = Glance(enrollment: "e", course: "Science 8", items: [])
    before.back = []
    var now = before
    now.back = [back]
    now.news = news
    // The first time a class is shown: nothing, so no pile of old ones.
    #expect(Reminding().notices(now, since: nil).isEmpty)
    let told = Reminding().notices(now, since: before)
    #expect(told.map(\.content.title) == ["Work Came Back", "New Bulletin · Science 8"])
    #expect(told.first?.content.body == "Cell Lab · Science 8")
    #expect(told.map { $0.content.userInfo["place"] as? String } == ["feedback", "bulletins"])
    #expect(Reminding().notices(now, since: now).isEmpty)
    #expect(Reminding(cameBack: false, bulletins: false).notices(now, since: before).isEmpty)
    #expect(Reminding(quiet: ["e"]).notices(now, since: before).isEmpty)
  }

  @Test func choicesAreKeptAndSignOutResetsThem() {
    let store = UserDefaults(suiteName: "Choices-" + UUID().uuidString)!
    let outside = Outside(store: store)
    outside.choose(Reminding(morningOf: 8 * 60))
    #expect(Outside(store: store).choices.morningOf == 8 * 60)
    outside.forget()
    #expect(Outside(store: store).choices == Reminding())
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
