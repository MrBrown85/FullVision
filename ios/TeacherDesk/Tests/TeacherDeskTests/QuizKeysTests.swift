import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A quiz graded and made with the keyboard, in a real window (docs/plans/quizzes-parity.md, N6, N13, C8 and Z3). macOS
/// gives buttons no keys unless Keyboard Navigation is on, so these are what a teacher with it off relies on.
@MainActor
struct QuizKeysTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // N6, N13: after a press on a name, ↓ opens the next student, and C marks that one Complete.
  @Test func arrowsMoveThroughTheNamesAndCMarksComplete() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (door, classId) = (desk.door, try #require(desk.classId))
    let work = try #require(try await door.readAssessments(classId).first { $0.title == "Growth Journal Check-In" })
    let page = SpokenWindow(QuizPage(desk: desk, link: QuizLink(classId: classId, id: work.id)).environment(desk))
    defer { page.close() }
    var picks: [Rules.QuizPick] = []
    let asked = Rules.QuizAsked(
      view: .student, student: nil, tryPicked: 0, onlyChanged: false, show: "", held: [], steps: [])
    try await until {
      picks = try await door.rules.readQuizPage(classId, assessmentId: work.id, asked: asked)?.picks ?? []
      return picks.count > 2
    }
    func mark(_ at: Int) async throws -> Bool? {
      let cell = Door.Cell(
        classId: classId, studentId: Door.StudentId(rawValue: picks[at].id), assessmentId: work.id)
      return try await door.readMark(cell).complete
    }
    var unmarked: Int?
    for each in picks.indices.dropFirst() where unmarked == nil {
      if try await mark(each) == nil { unmarked = each }
    }
    let at = try #require(unmarked)
    // A name is one button with its figure.
    var before = ""
    try await until {
      before = page.words.first { $0.hasPrefix(picks[at - 1].name) && page.canPress($0) } ?? ""
      return !before.isEmpty
    }
    try page.press(before)
    try await Task.sleep(for: .milliseconds(300))
    try page.key("\u{F701}", 125)
    try await Task.sleep(for: .milliseconds(300))
    try page.key("c", 8)
    try await until { try await mark(at) == true }

    // N12: pressed again, it comes off.
    try page.press(before)
    try await Task.sleep(for: .milliseconds(300))
    try page.key("\u{F701}", 125)
    try await until { page.canPress("Complete") }
    try page.press("Complete")
    try await until { try await mark(at) == nil }
  }

  // C8, Z3: Escape leaves the keyboard on the question it closed, and one taken away leaves it on the next. Return then
  // opens that one: with the keyboard anywhere else, Return is the form's Create, which stops at Question 1.
  @Test func theKeyboardStaysWithTheQuestionThatChanged() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    desk.makeQuiz()
    try await until { desk.making?.shown.hasQuiz == true }
    let form = try #require(desk.making)
    let maker = form.quiz
    let page = SpokenWindow(NewAssessmentSheet(model: form).environment(desk))
    defer {
      TypingTurn.end(page.window)
      page.close()
    }
    // Tall enough for every question to be drawn.
    page.window.setContentSize(NSSize(width: 860, height: 2000))
    try await TypingTurn.take(page.window)
    try await until { maker.shown?.question != nil }
    for count in 2...4 {
      maker.list(.add, "true_false")
      try await until { maker.shown?.rows.count == count }
    }
    let rows = try #require(maker.shown).rows.map(\.key)
    maker.list(.open, rows[2])
    try await until { maker.shown?.open == rows[2] }
    try await Task.sleep(for: .milliseconds(400))
    try page.key("\u{1b}", 53)
    try await until { maker.shown?.open.isEmpty == true }
    try await Task.sleep(for: .milliseconds(300))
    try page.key("\r", 36)
    try await until { maker.shown?.open == rows[2] }
    try #require(maker.shown?.open == rows[2], "The keyboard was on \(page.window.firstResponder.debugDescription)")

    maker.list(.done)
    try await until { maker.shown?.open.isEmpty == true }
    maker.remove(rows[1])
    try await until { maker.shown?.rows.count == 3 }
    try await Task.sleep(for: .milliseconds(300))
    try page.key("\r", 36)
    try await until { maker.shown?.open == rows[2] }
    maker.list(.done)
    try await until { maker.shown?.open.isEmpty == true }
    maker.list(.undo)
    try await until { maker.shown?.rows.map(\.key) == rows }
    try await Task.sleep(for: .milliseconds(300))
    try page.key("\r", 36)
    try await until { maker.shown?.open == rows[1] }
  }
}
