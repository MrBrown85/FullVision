import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// What the grader saves through the web's own functions (Grade/Pack) is still there when the app opens again.
@MainActor
struct GradeTests {
  private func restarted(_ work: (Engine) async throws -> Void) async throws -> Engine {
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let first = Engine(store: store, host: nil)
    try await first.start()
    _ = try await first.call("FullVisionTeacher.startDemo()")
    _ = try await first.call("FullVisionTeacher.open()")
    try await work(first)
    let again = Engine(store: store, host: nil)
    try await again.start()
    _ = try await again.call("FullVisionTeacher.open()")
    return again
  }

  @Test func marksOnAPageAreKeptThroughARestart() async throws {
    let page = "'sci8', 'sci8a1', 'st1', 'demo-sub-st1-sci8a1-p1'"
    let line = #"[{ id: 'm1', type: 'pen', color: 'red', width: 0.004, points: [[0.1, 0.2], [0.5, 0.2]] }]"#
    let again = try await restarted { engine in
      let said = try await engine.value(
        String.self, "FVGrade.savePageMarks('sci8', 'demo-sub-st1-sci8a1-p1', \(line), 0)")
      #expect(said == "")
    }
    let kept = try await again.call("FVGrade.pageMarks(\(page), false).then(p => p.marks.map(m => m.id))")
    #expect(kept == #"["m1"]"#)
  }

  @Test func aWritingCommentIsKeptThroughARestart() async throws {
    let again = try await restarted { engine in
      _ = try await engine.call(
        """
        FVGrade.writing('sci8', 'sci8a4', 'st8').then(w => FVGrade.saveWritingComment('sci8', 'sci8a4', 'st8',
          { id: '', start: 0, end: 7, text: 'Strong start' }, w.rev))
        """)
    }
    let texts = try await again.call("FVGrade.writing('sci8', 'sci8a4', 'st8').then(w => w.comments.map(c => c.text))")
    #expect(texts?.contains("Strong start") == true)
  }

  /// Each date is one heading over its pieces, newest first, and a category wears the website's colours.
  @Test func theListIsByDateWithEachCategorysColours() async throws {
    let engine = try await restarted { _ in }
    let list = try #require(try await engine.value(GradeList.self, "FVGrade.list('sci8', 'all')"))
    #expect(list.days.count > 1)
    #expect(Set(list.days.map(\.title)).count == list.days.count)
    let rows = list.days.flatMap(\.rows)
    let checks = try #require(rows.flatMap(\.chips).first { $0.name == "Quizzes & Checks" })
    #expect(checks.fill == 0xF5E9FB)  // hsl(280, 70%, 95%), third in CATEGORY_PALETTE
    // The rest of what the Mac's card says of it.
    let lab = try #require(rows.first { $0.title == "Light Refraction Lab" })
    #expect(lab.chips.map(\.name) == ["Labs & Investigations", "Lab Investigation Rubric", "Pair"])
    #expect(lab.due.hasPrefix("Due "))
  }

  /// A list with nothing in it is not on the slider; asked for, the first that has something answers.
  @Test func anEmptyListIsNotOnTheSlider() async throws {
    let engine = try await restarted { _ in }
    func list(_ mode: String) async throws -> GradeList {
      try #require(try await engine.value(GradeList.self, "FVGrade.list('sci8', '\(mode)')"))
    }
    let first = try await list("toreturn")
    #expect(first.mode == "toreturn")
    #expect(first.segments.map(\.value) == ["tograde", "toreturn", "all"])
    for piece in first.returns { _ = try await engine.call("FVGrade.returnAll('sci8', '\(piece.id)')") }
    let returned = try await list("toreturn")
    #expect(returned.mode == "tograde")
    #expect(returned.segments.map(\.value) == ["tograde", "all"])
    // Nothing waits: no work in the class has been handed in.
    let none = "({ tograde: 0, ids: { tograde: [], notin: [] } })"
    _ = try await engine.call("(GraderWork.workCounts = () => \(none), GraderQuiz.work = () => null, 0)")
    let done = try await list("tograde")
    #expect(done.mode == "all")
    #expect(done.segments.map(\.value) == ["all"])
  }
}
