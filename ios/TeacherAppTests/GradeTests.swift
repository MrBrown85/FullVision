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

  /// Return on the To Return list gives every student it names their grade, and they are still returned after a restart.
  @Test func gradesReturnedFromTheListStayReturned() async throws {
    let science = Door.ClassId(rawValue: "sci8")
    var given: [Rules.PhonePieceToReturn] = []
    let again = try await restarted { engine in
      given = try await Rules(engine).readPhoneList(science, asked: .toReturn).returns
      for piece in given {
        _ = try await Door(engine).returnGrades(science, assessmentId: piece.id, studentIds: piece.students)
      }
    }
    #expect(!given.isEmpty)
    for piece in given {
      for student in piece.students {
        let state = "GradeState.stateOf('sci8', '\(student.rawValue)', '\(piece.id.rawValue)') === GradeState.RETURNED"
        #expect(try await again.call(state) == "true")
      }
    }
    #expect(try await Rules(again).readPhoneList(science, asked: .toReturn).returns.isEmpty)
  }
}
