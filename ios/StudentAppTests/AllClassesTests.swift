import Foundation
import Testing

@testable import StudentApp

@Suite struct AllClassesTests {
  private let today = Day("2026-12-21")!.date

  private func glances() -> [Glance] {
    let day = { (n: Int) in Calendar.current.date(byAdding: .day, value: n, to: today) }
    var science = Glance(
      enrollment: "s", course: "Science 8",
      items: [
        .init(id: "a", title: "Proposal", kind: .due, due: day(1), enrollment: "s"),
        .init(id: "b", title: "Quick Check", kind: .missing, due: day(-3), enrollment: "s"),
      ])
    science.back = [.init(id: "c", title: "Cell Lab", enrollment: "s")]
    science.news = .init(id: "n", body: "Bring goggles.", at: nil, new: true, photo: false)
    var socials = Glance(
      enrollment: "h", course: "Socials 10",
      items: [
        .init(id: "d", title: "Essay", kind: .due, due: day(0), enrollment: "h"),
        .init(id: "e", title: "Map", kind: .due, due: day(10), enrollment: "h"),
      ])
    socials.news = .init(id: "m", body: "Read chapter 3.", at: nil, new: false, photo: false)
    let gone = Glance(
      enrollment: "x", course: "Gave Back",
      items: [.init(id: "z", title: "Old", kind: .missing, due: nil, enrollment: "x")])
    return [science, socials, gone]
  }

  @Test func everyClassInOneListMostUrgentFirst() {
    let all = AllClasses(glances(), classes: ["s", "h"], today: today)
    #expect(all.groups.map(\.title) == ["Missing", "Due Today", "Due Tomorrow", "Next Week"])
    #expect(all.groups[3].rows.first?.line(under: "Next Week", today: today) == "Socials 10 · Due Dec 31")
    #expect(all.groups[1].rows.first?.line(under: "Due Today", today: today) == "Socials 10")
    #expect(all.groups.map { $0.rows.map(\.item.title) } == [["Quick Check"], ["Essay"], ["Proposal"], ["Map"]])
    #expect(all.groups[1].rows.first?.course == "Socials 10")
    // A card given back leaves the list; a bulletin already seen is not new.
    #expect(!all.groups.flatMap(\.rows).contains { $0.item.id == "z" })
    #expect(all.back.map(\.piece.title) == ["Cell Lab"] && all.news.map(\.course) == ["Science 8"])
    #expect(all.week.map(\.count) == [1, 1, 0, 0, 0, 0, 0])
  }

  @Test func aDayOfTheWeekShowsOnlyWhatIsDueThatDay() {
    let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: today)
    let all = AllClasses(glances(), classes: ["s", "h"], today: today, day: tomorrow)
    #expect(all.groups.flatMap(\.rows).map(\.item.title) == ["Proposal"])
    #expect(all.back.isEmpty && all.news.isEmpty)
  }
}
