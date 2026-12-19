import Foundation
import StudentAPI
import Testing

@testable import StudentApp

private let madeOn = Day("2026-12-18")!

@Suite struct DemoClassTests {
  @Test(arguments: DemoClass.Grading.allCases) func bothClassesOpen(_ grading: DemoClass.Grading) throws {
    let pages = try DemoClass.pages(grading, today: madeOn)
    #expect(pages.map(\.name) == ["Science 8", "Humanities 8"])
    for page in pages { #expect(page.pieces.count == page.reply.assessments.count) }
    #expect(pages[0].learning?.mode == (grading == .both ? .both : .proficiency))
  }

  @Test func assignmentsAndMyLearningHoldWhatTheWebPageShows() throws {
    let page = try DemoClass.pages(.both, today: madeOn)[0]
    #expect(page.toDo.map(\.title) == ["Immune System Quick Check", "Disease Research Poster", "Data Patterns Quick Check"])
    #expect(page.comingUp.map(\.title) == ["Science Fair Proposal"])
    #expect(
      page.work.map(\.title) == [
        "Immune System Quick Check", "Energy Transfer Investigation", "Cell Structure Quiz", "Cell Microscope Lab",
        "Ecosystem Connections Essay", "KMT & States of Matter Lab", "Lab Safety Contract",
      ])
    let lines = page.work.map { $0.standing(countsAsZero: page.missingCountsAsZero) }
    #expect(lines[0] == "Due Dec 13 · counts as 0 until it’s in")
    #expect(lines[5] == "Returned Nov 29 · Late")
    #expect(lines[6] == "Updated Dec 15 · was Incomplete")
  }

  @Test func missingCountsAsZeroOnlyWithAPercentage() throws {
    let page = try DemoClass.pages(.proficiency, today: madeOn)[0]
    #expect(page.work[0].standing(countsAsZero: page.missingCountsAsZero) == "Due Dec 13")
  }

  @Test func datesMoveToTodaySoTheSampleNeverGoesStale() throws {
    let later = madeOn.adding(200)
    let page = try DemoClass.pages(.both, today: later)[0]
    #expect(page.toDo.count == 3 && page.comingUp.count == 1)
    #expect(page.toDo.map { Standing($0, today: later)?.word } == ["Missing", "Not Handed In Yet", "Due Today"])
    #expect(DemoClass.move(#"{"a":"2026-12-31T16:00:00","b":"12-31"}"#, by: 1) == #"{"a":"2027-01-01T16:00:00","b":"12-31"}"#)
  }
}

@Suite struct StandingTests {
  @Test(arguments: [(-3, "Not Handed In Yet"), (0, "Due Today"), (1, "Due Tomorrow"), (4, "In 4 Days")])
  func theBandSaysHowFarOffWorkIs(days: Int, word: String) throws {
    let page = try DemoClass.pages(.both, today: madeOn)[0]
    let poster = try #require(page.pieces.first { $0.title == "Disease Research Poster" })
    let today = try #require(poster.due).adding(-days)
    #expect(Standing(poster, today: today)?.word == word)
  }

  @Test func onlyTheTeacherMakesWorkMissing() throws {
    let page = try DemoClass.pages(.both, today: madeOn)[0]
    let missing = try #require(page.pieces.first { $0.isMissing })
    #expect(Standing(missing, today: madeOn) == Standing(missing, today: madeOn.adding(90)))
    let late = try #require(page.pieces.first { $0.title == "Disease Research Poster" })
    #expect(Standing(late, today: madeOn.adding(90))?.kind == .past)
  }
}

@Suite struct DayTests {
  @Test func aMomentIsReadInBCTime() {
    #expect(Day("2026-12-13T05:30:00Z") == Day("2026-12-12"))
    #expect(Day("2026-12-12T20:15:00.123456+00:00") == Day("2026-12-12"))
    #expect(Day("2026-12-13")?.short == "Dec 13")
    #expect(Day("2026-12-18")?.withWeekday == "Fri, Dec 18")
    #expect(Day("") == nil && Day("soon") == nil)
  }
}

@MainActor @Suite struct SessionTests {
  @Test func openingFeedbackClearsItsDot() throws {
    let session = Session(grading: .both)
    let piece = try #require(session.page?.work.first { session.isNew($0) })
    let before = session.newCount
    session.open(piece)
    #expect(session.newCount == before - 1 && !session.isNew(piece))
  }

  @Test func switchingClassKeepsToThatClassWhenTheGradingChanges() throws {
    let session = Session(grading: .both)
    let second = try #require(session.pages.last)
    session.switchClass(to: second.enrollment)
    #expect(session.page?.name == "Humanities 8")
    session.grading = .proficiency
    #expect(session.page?.name == "Humanities 8")
  }
}
