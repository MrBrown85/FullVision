import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The rest of Class Results, on the sample class: other classes, what has been written, work that is done or not, and
/// a reading benchmark. Each test names the lines of docs/plans/class-results-parity.md it proves.
@MainActor @Suite(.inTime)
struct ClassResultsFollowUpTests {
  private static let (quiz, contract) = ("sci8q12", "sci8q4")

  private func open(_ id: String, setUp: String = "0") async throws -> GridInWindow {
    let page = try await GridInWindow(OneMac(), setUp: setUp)
    page.model.pressAverage(try page.column(id))
    try await page.settle()
    return page
  }

  @Test("C8: the same work in another class")
  func showsOtherClasses() async throws {
    let page = try await open(Self.quiz, setUp: Self.twoClasses)
    let results = page.model.results
    try await until { results.shown?.others.isEmpty == false }
    #expect(results.shown?.others.map(\.name) == ["This Class", "Science 8 Block B"])
    #expect(results.shown?.others.map(\.text) == ["7.4/10 · 74%", "7.4/10 · 74%"])
  }

  static let twoClasses = """
    saveAssessments('sci8', getAssessments('sci8').map(a => (a.id === 'sci8q12' ? { ...a, copyGroup: 'g1' } : a))),
    saveCourses({ ...COURSES, sci8b: { ...COURSES.sci8, id: 'sci8b', name: 'Science 8 Block B' } }),
    saveStudents('sci8b', getStudents('sci8')),
    saveAssessments('sci8b', getAssessments('sci8')),
    saveScores('sci8b', getScores('sci8'))
    """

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
    let (blank, gone, column) = (students("unmarked"), students("gone"), try page.column(Self.contract))
    #expect(Set(blank).isSuperset(of: ["st1", "st2", "st3", "st4"]))
    let was = page.sheet.rows.map { $0.marks[column].shown }
    page.model.markUnmarked(.missing)
    try await page.settle()
    #expect(students("unmarked") == ["st2"] && students("gone").count == gone.count + blank.count - 1)
    let commented = try #require(page.sheet.rows.firstIndex { $0.student.id.rawValue == "st2" })
    #expect(try await page.saved(commented, column).comment == "See me")
    page.model.takeBack()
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
    #expect(shown.reading?.moves?.down == 1)
    #expect(shown.lists.last?.students.first?.move != nil)
    let part = try #require(windows[1].parts.last)
    results.pick(part.key)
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
