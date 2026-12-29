import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A quiz graded with the keyboard, in a real window (docs/plans/quizzes-parity.md, N12 and N13). macOS
/// gives buttons no keys unless Keyboard Navigation is on, so these are what a teacher with it off relies on.
@MainActor @Suite(.inTime)
struct QuizKeysTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // N6, N13: after a press on a name, ↓ opens the next student, C marks that one Complete, and C again marks the one it
  // went on to. As fast as fingers go: before the page has shown any of it.
  @Test func arrowsMoveThroughTheNamesAndCMarksComplete() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (door, classId) = (desk.door, try #require(desk.classId))
    let work = try #require(try await door.readAssessments(classId).first { $0.title == "Growth Journal Check-In" })
    let page = SpokenWindow(QuizPage(desk: desk, link: QuizLink(classId: classId, id: work.id)).environment(desk))
    defer { page.close() }
    var picks: [Rules.QuizPick] = []
    func asked(_ student: Door.StudentId?) -> Rules.QuizAsked {
      Rules.QuizAsked(
        view: .student, student: student, tryPicked: 0, onlyChanged: false, show: "", held: [], steps: [])
    }
    try await until {
      picks = try await door.rules.readQuizPage(classId, assessmentId: work.id, asked: asked(nil))?.picks ?? []
      return picks.count > 2
    }
    func mark(_ at: Int) async throws -> Bool? {
      let cell = Door.Cell(
        classId: classId, studentId: Door.StudentId(rawValue: picks[at].id), assessmentId: work.id)
      return try await door.readMark(cell).complete
    }
    var (unmarked, next): (Int?, Int?) = (nil, nil)
    // C marks only one who sent it.
    for each in picks.indices.dropFirst() where unmarked == nil {
      let id = Door.StudentId(rawValue: picks[each].id)
      let shown = try await door.rules.readQuizPage(classId, assessmentId: work.id, asked: asked(id))?.student
      guard let after = shown?.afterMark, try await mark(each) == nil else { continue }
      (unmarked, next) = (each, picks.firstIndex { $0.id == after.rawValue })
    }
    let (at, then) = (try #require(unmarked), try #require(next))
    let was = try await (mark(at - 1), mark(then))
    try #require(then != at && then != at - 1 && was.1 == nil)
    // A name is one button with its figure.
    var before = ""
    try await until {
      before = page.words.first { $0.hasPrefix(picks[at - 1].name) && page.canPress($0) } ?? ""
      return !before.isEmpty
    }
    try page.press(before)
    try await until { page.window.firstResponder !== page.window }
    try page.key("\u{F701}", 125)
    try page.key("c", 8)
    try page.key("c", 8)
    try await until {
      let now = try await [mark(at), mark(then)]
      return now == [true, true]
    }
    #expect(try await mark(at - 1) == was.0)

    // N12: pressed again, it comes off. On a page opened at that student: the one before has a Complete of their own.
    let link = QuizLink(classId: classId, id: work.id, student: Door.StudentId(rawValue: picks[at].id))
    let again = SpokenWindow(QuizPage(desk: desk, link: link).environment(desk))
    defer { again.close() }
    try await until { again.canPress("Complete") }
    try again.press("Complete")
    try await until { try await mark(at) == nil }
  }
}
