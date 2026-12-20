import Foundation
import Testing

@testable import TeacherApp

/// Shake to Undo puts a level back through the web's own Grader.undo (Grade/Pack/undo.mjs), newest first.
@MainActor
struct ShakeUndoTests {
  @Test func undoPutsLevelsBackNewestFirst() async throws {
    let store = Store(url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
    let engine = Engine(store: store, host: nil)
    try await engine.start()
    _ = try await engine.call("FullVisionTeacher.startDemo()")
    _ = try await engine.call("FullVisionTeacher.open()")
    let seen = try await engine.call(
      """
      (() => {
        const row = () => FVGrade.card('sci8', 'sci8a1', 'st2', false).parts[0].rows[0];
        const on = () => (row().buttons.find(b => b.on) || { said: 'none' }).said;
        const id = row().id;
        const seen = [on()];
        FVGrade.setLevel('sci8', 'sci8a1', 'st2', id, 2);
        FVGrade.setLevel('sci8', 'sci8a1', 'st2', id, 3);
        seen.push(on());
        FVGrade.undoMark('sci8');
        seen.push(on());
        FVGrade.undoMark('sci8');
        seen.push(on());
        return seen;
      })()
      """)
    let list = try JSONDecoder().decode([String].self, from: Data((seen ?? "[]").utf8))
    #expect(list.count == 4)
    #expect(list[1] == "Proficient")
    #expect(list[2] == "Developing")
    #expect(list[3] == list[0])
  }
}
