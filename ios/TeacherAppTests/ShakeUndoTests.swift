import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// Shake to Undo puts a level back through the web's own Grader.undo (Grade/Pack/undo.mjs): newest first, only real
/// changes, never a cell changed since, and never in a class the teacher has left.
@MainActor
struct ShakeUndoTests {
  /// Demo Mode's class, with `row()` the first row of Light Refraction Lab for st2 and `on()` its chosen level.
  private func run(_ body: String) async throws -> [String] {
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
        const seen = [];
        \(body)
        return seen.map(String);
      })()
      """)
    return try JSONDecoder().decode([String].self, from: Data((seen ?? "[]").utf8))
  }

  @Test func undoPutsLevelsBackNewestFirst() async throws {
    let seen = try await run(
      """
      seen.push(on());
      FVGrade.setLevel('sci8', 'sci8a1', 'st2', id, 2);
      FVGrade.setLevel('sci8', 'sci8a1', 'st2', id, 3);
      seen.push(on());
      FVGrade.undoMark('sci8');
      seen.push(on());
      FVGrade.undoMark('sci8');
      seen.push(on());
      """)
    #expect(seen == [seen[0], "Proficient", "Developing", seen[0]])
  }

  @Test func aRefusedChangeOrOneThatDoesNothingIsNotKept() async throws {
    let seen = try await run(
      """
      const a = getAssessments('sci8').find(x => x.scoreMode === 'points');
      seen.push(FVGrade.setPoints('sci8', a.id, 'st2', '999999') !== '', FVGrade.undoKept());
      FVGrade.setMod('sci8', 'sci8a1', 'st2', id, 1);
      seen.push(FVGrade.undoKept());
      FVGrade.setLevel('sci8', 'sci8a1', 'st2', id, 2);
      seen.push(FVGrade.undoKept());
      """)
    #expect(seen == ["true", "false", "false", "true"])
  }

  @Test func aCellChangedSinceIsLeftAlone() async throws {
    let seen = try await run(
      """
      FVGrade.setLevel('sci8', 'sci8a1', 'st2', id, 2);
      const cell = getScores('sci8').st2.find(s => s.assessmentId === 'sci8a1' && Number(s.score) === 2);
      Grader.setLevelOnPhone('sci8', 'st2', 'sci8a1', cell.tagId, 4, 0);
      seen.push(on());
      FVGrade.undoMark('sci8');
      seen.push(on());
      """)
    #expect(seen == ["Extending", "Extending"])
  }

  @Test func nothingIsUndoneAfterTheClassChangesOrTheGraderCloses() async throws {
    let seen = try await run(
      """
      FVGrade.setLevel('sci8', 'sci8a1', 'st2', id, 2);
      FVGrade.undoMark('another-class');
      seen.push(on());
      FVGrade.undoClear();
      FVGrade.undoMark('sci8');
      seen.push(on());
      """)
    #expect(seen == ["Developing", "Developing"])
  }
}
