import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The rest of Class Results, on the sample class: other classes, what has been written, work that is done or not, and
/// a reading benchmark. Each test names the lines of docs/plans/class-results-parity.md it proves.
@MainActor
struct ClassResultsFollowUpTests {
  private static let (quiz, contract) = ("sci8q12", "sci8q4")

  private func open(_ id: String, setUp: String = "0") async throws -> GridInWindow {
    let page = try await GridInWindow(OneMac(), setUp: setUp)
    page.model.pressAverage(try page.column(id), page.desk)
    try await page.settle()
    return page
  }

  @Test("C8: the same work in another class, whose name opens it")
  func showsOtherClasses() async throws {
    let page = try await open(Self.quiz, setUp: Self.twoClasses)
    let results = page.model.results
    try await until { results.shown?.others.isEmpty == false }
    #expect(results.shown?.others.map(\.name) == ["This Class", "Science 8 Block B"])
    #expect(results.shown?.others.map(\.text) == ["7.4/10 · 74%", "7.4/10 · 74%"])
    let panel = PanelInWindow(page)
    defer { panel.close() }
    // The first two are links: Edit Assessment Details, and Print.
    try await until { panel.buttons.count > 2 }
    try panel.press(panel.buttons[2])
    try await until { page.desk.classId?.rawValue == "sci8b" }
  }

  static let twoClasses = """
    saveAssessments('sci8', getAssessments('sci8').map(a => (a.id === 'sci8q12' ? { ...a, copyGroup: 'g1' } : a))),
    saveCourses({ ...COURSES, sci8b: { ...COURSES.sci8, id: 'sci8b', name: 'Science 8 Block B' } }),
    saveStudents('sci8b', getStudents('sci8')),
    saveAssessments('sci8b', getAssessments('sci8')),
    saveScores('sci8b', getScores('sci8'))
    """

  @Test("F2: a name opens the student's page, with designations beside it as tags")
  func opensTheStudent() async throws {
    let page = try await open(Self.quiz)
    let panel = PanelInWindow(page)
    defer { panel.close() }
    let first = try #require(page.model.results.shown?.lists.first?.students.first?.student)
    // The names in a list are the narrow buttons at its left, under the chart.
    func names() -> [NSRect] { panel.buttons.filter { $0.minX == 24 && $0.height < 20 } }
    try await until { !names().isEmpty }
    try panel.press(names()[0])
    try await until { page.desk.place == .student(first.id) }
    let plain = try panel.drawn()
    try await page.run(
      "saveStudents('sci8', getStudents('sci8').map(s => (s.id === '\(first.id.rawValue)' ? { ...s, designations: ['Q'] } : s)))"
    )
    #expect(page.model.results.shown?.lists.first?.students.first?.student.designations.map(\.code) == ["Q"])
    try await Task.sleep(for: .milliseconds(500))
    #expect(try panel.drawn() != plain)
  }

  @Test("C10: every colour is a level's or a status's", arguments: ["sci8a4", "sci8q12", "sci8q4"])
  func coloursOnlyLevels(_ id: String) async throws {
    let page = try await open(id)
    let panel = PanelInWindow(page)
    defer { panel.close() }
    try await Task.sleep(for: .milliseconds(500))
    let drawn = try panel.drawn()
    #expect(try drawn.count(Look.mark(3)) > 100)
    let levels = [1, 2, 3, 4].flatMap { [Look.mark($0), Look.markWords($0), Look.markSoft($0)] }
    #expect(try drawn.strays(from: levels + [Look.score1Dark, Look.accentPurple, Look.markLate]) == 0)
  }

  @Test("F5 F6: how many have a comment and who has none, and the newest observations")
  func saysWhatIsWritten() async throws {
    let page = try await open("sci8q1", setUp: "saveScoreComment('sci8', 'st1', 'sci8q1', 'Clear work')")
    let shown = try #require(page.model.results.shown)
    #expect(shown.names?.title == "Feedback Written" && shown.names?.count == "1 of 25")
    #expect(shown.names?.show == "Show the 24 Without Comments" && shown.names?.students.count == 24)
    #expect(shown.seen?.count == 2 && shown.seen?.newest.count == 2)
  }

  @Test("F7 F8: Mark Missing marks every blank but one with a comment, and one Undo brings them all back")
  func marksTheBlanks() async throws {
    let page = try await open(
      Self.contract,
      setUp: """
        saveScores('sci8', Object.fromEntries(Object.entries(getScores('sci8')).map(([id, all]) =>
          [id, ['st1', 'st2', 'st3', 'st4'].includes(id) ? all.filter(s => s.assessmentId !== 'sci8q4') : all]))),
        saveScoreComment('sci8', 'st2', 'sci8q4', 'See me')
        """)
    let results = page.model.results
    func students(_ key: String) -> [String] {
      results.shown?.lists.first { $0.key == key }?.students.map(\.student.id.rawValue) ?? []
    }
    #expect(results.shown?.lists.map(\.title) == ["Incomplete", "Unmarked", "Missing or Excused"])
    #expect(results.shown?.names?.title == "Complete" && results.shown?.names?.show == "Show Names")
    let (blank, gone, column) = (students("unmarked"), students("gone"), try page.column(Self.contract))
    #expect(Set(blank).isSuperset(of: ["st1", "st2", "st3", "st4"]))
    let was = page.sheet.rows.map { $0.marks[column].shown }
    page.model.markUnmarked(.missing, page.desk)
    try await page.settle()
    #expect(page.model.told?.words == "\(blank.count - 1) blank cells marked Missing")
    #expect(students("unmarked") == ["st2"] && students("gone").count == gone.count + blank.count - 1)
    let commented = try #require(page.sheet.rows.firstIndex { $0.student.id.rawValue == "st2" })
    #expect(try await page.saved(commented, column).comment == "See me")
    page.model.takeBack(page.desk)
    try await page.settle()
    #expect(students("unmarked") == blank && students("gone") == gone)
    #expect(page.sheet.rows.map { $0.marks[column].shown } == was)
  }

  @Test("G1 G2 G3 G4: a reading benchmark's latest window, each window, who moved, and whom to follow up with")
  func readsABenchmark() async throws {
    let page = try await open(Self.quiz, setUp: Self.reading)
    let results = page.model.results
    let shown = try #require(results.shown)
    #expect(
      shown.figures.map { "\($0.name) \($0.text)" }
        == ["Median Words Correct 112.5", "Tested 4 of 27"])
    #expect(shown.levels.reduce(0) { $0 + $1.students.count } == 4 && shown.trend == nil)
    let windows = try #require(shown.reading?.windows)
    #expect(windows.map(\.name) == ["Beginning of Year", "Middle of Year", "End of Year"])
    #expect(windows.last?.parts.isEmpty == true)
    #expect(shown.reading?.moves?.down == 1)
    #expect(shown.lists.map(\.title) == ["Intensive", "Moved Down"])
    #expect(shown.lists.last?.students.first?.move != nil)
    let part = try #require(windows[1].parts.last)
    results.pick(part.key, page.desk)
    try await until { results.shown?.picked == part.key }
    let list = try #require(results.shown?.lists.first)
    #expect(list.title.hasSuffix(" at Middle of Year") && Double(list.students.count) == part.count)
    #expect(list.students.allSatisfy { $0.score.hasSuffix(" words") })
  }

  static let reading = """
    saveAssessments('sci8', getAssessments('sci8').map(a =>
      a.id === 'sci8q12' ? { ...a, scoreMode: 'dibels', maxPoints: null } : a)),
    [[100, 135], [130, 90], [150, 160], [null, 60]].forEach(([boy, moy], at) => {
      if (boy) saveDibelsScore('sci8', 'st' + (at + 1), 'sci8q12', 'boy', { orfWrc: boy, orfErrors: 4 });
      saveDibelsScore('sci8', 'st' + (at + 1), 'sci8q12', 'moy', { orfWrc: moy });
    })
    """
}
