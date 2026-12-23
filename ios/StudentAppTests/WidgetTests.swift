import Foundation
import Testing

@testable import StudentApp

@MainActor @Suite struct WidgetTests {
  private func day(_ text: String, _ hour: Int = 12) -> Date {
    Calendar.current.date(bySettingHour: hour, minute: 0, second: 0, of: Day(text)!.date)!
  }
  private func glance(_ items: [Glance.Item], _ course: String = "Science 8") -> Glance {
    Glance(enrollment: course, course: course, items: items)
  }
  private func item(_ title: String, _ kind: Glance.Item.Kind, _ due: String?) -> Glance.Item {
    Glance.Item(id: title, title: title, kind: kind, due: due.map { day($0) }, enrollment: "Science 8")
  }

  @Test func theWidgetRisesTheAfternoonBeforeAndTheMorningOf() {
    let science = [glance([item("Proposal", .due, "2026-12-23"), item("Old", .missing, "2026-12-22")])]
    #expect(Glance.rank(day("2026-12-22", 16), science)?.score == 100)
    #expect(Glance.rank(day("2026-12-22", 9), science) == nil)
    #expect(Glance.rank(day("2026-12-23", 8), science)?.score == 50)
    #expect(Glance.rank(day("2026-12-23", 16), science) == nil)
  }

  @Test func siriSaysWhatIsToDoAndWhatIsDueTomorrow() {
    let science = glance([
      item("Cell Lab", .revise, "2026-12-22"), item("Quick Check", .missing, nil), item("Proposal", .due, "2026-12-23"),
    ])
    #expect(
      Saying.due([science], on: day("2026-12-22"))
        == "You have 2 to do: Cell Lab, revise by Tue; Quick Check, missing. Next up: Proposal, due tomorrow.")
    #expect(Saying.tomorrow([science], on: day("2026-12-22")) == "Due tomorrow: Proposal.")
    #expect(Saying.tomorrow([science], on: day("2026-12-23")) == "Nothing is due tomorrow.")
    #expect(Saying.due([], on: day("2026-12-22")) == Saying.signedOut)
  }

  @Test func eachLinkOpensItsPlaceInItsClass() async throws {
    let session = Session(live: FakeServer(), store: FakeStore())
    let entry = CardEntry(adding: false)
    entry.typed = "p3r8 wdk4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let page = try #require(session.page)
    let back = try #require(page.listed.first { $0.stand == .back })
    let toDo = try #require(page.toDo.first { $0.takesWork && $0.stand == .toDo })

    await session.follow(Glance.link(back.id, page.enrollment, "feedback"))
    #expect(session.section == .learning && session.feedbackUp == back.id)
    await session.follow(Glance.link(nil, page.enrollment, "reflect"))
    #expect(session.section == .reflect)
    await session.follow(Glance.link(toDo.id, page.enrollment, "handin"))
    #expect(session.section == .assignments && session.bringUp == toDo.id && session.handIns?.showing?.piece == toDo.id)
  }

  @Test func theWidgetsGetTheRevisionAskThePlanAndWhatCameBack() async throws {
    let page = try #require(try DemoClass.pages(.both, revising: true, today: Day("2026-12-19")!).first)
    let glance = Outside.glance(page) { _ in false }
    let lab = try #require(glance.items.first { $0.kind == .revise })
    #expect(lab.ask?.isEmpty == false && lab.takes == true)
    #expect(glance.items.contains { $0.plan != nil })
  }

  @Test func rightNowPutsMissingFirstThenWhatCameBackThenTomorrow() {
    var science = glance([
      item("Proposal", .due, "2026-12-23"), item("Quick Check", .missing, nil), item("Lab", .revise, "2026-12-24"),
      item("Poster", .due, "2026-12-30"),
    ])
    science.back = [Glance.Back(id: "b", title: "Cell Quiz", enrollment: "Science 8")]
    science.news = Glance.News(id: "n", body: "Bring a question.", at: nil, new: true, photo: false)
    let list = RightNow.list([science], on: day("2026-12-22"))
    #expect(list.map(\.title) == ["Quick Check", "Lab", "Cell Quiz", "Bring a question.", "Proposal", "Poster"])
    #expect(list[0].label == "Missing" && list[2].link.absoluteString.hasPrefix("fullvision://feedback/b"))
    #expect(RightNow.list([glance([])], on: day("2026-12-22")).map(\.kind) == [.done])
  }
}
