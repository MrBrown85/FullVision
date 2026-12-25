import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Boxes that go by their place in a list, when what is before them changes while one has the keyboard. The words left in
/// it were told again as it was left, for what had come to that place, and would have been saved.
@MainActor @Suite(.inTime)
struct PlacedBoxesTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  enum Part: String, CaseIterable {
    case name = "Second Level"
    case words = "What the second looks like"
    case comment = "Said of the second"
  }

  @Test(arguments: Part.allCases)
  func aLevelPutInBeforeTheBoxTypedInHasNoneOfItsWords(_ part: Part) async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (classId, rules) = (try #require(desk.classId), desk.door.rules)
    let opened = try #require(try await rules.newRubricOpened(classId, style: .standard, guide: nil))
    let row = try #require(opened.editor.rows.first).id
    _ = try await rules.rubricWindowDid(.level(.levelName, 2, Part.name.rawValue))
    _ = try await rules.rubricWindowDid(.row(.words, row, level: 2, Part.words.rawValue))
    let ready = try #require(try await rules.rubricWindowDid(.row(.comment, row, level: 2, Part.comment.rawValue)))
    let grid = GridShown(ready.editor, open: row.rawValue, rules)
    let window = try await shownInWindow(GridAlone(grid: grid).environment(desk))
    defer { close(window) }
    let box = try await self.box(part.rawValue, in: window)
    window.makeFirstResponder(box)
    try #require(box.currentEditor() != nil)
    // The new one takes the second place.
    let isLowFirst = ready.editor.heads.first?.key == 1
    grid.did(.level(isLowFirst ? .levelBefore : .levelAfter, 2))
    try await until { grid.shown.heads.count == ready.editor.heads.count + 1 }
    try await Task.sleep(for: .milliseconds(300))
    window.makeFirstResponder(nil)
    try await Task.sleep(for: .milliseconds(300))
    await grid.turns.last?.value
    let kept = try #require(try await rules.readRubricWindow()).editor
    let cells = try #require(kept.rows.first).cells
    #expect(kept.heads.first { $0.key == 2 }?.name == "New Level")
    #expect(kept.heads.first { $0.key == 3 }?.name == Part.name.rawValue)
    #expect(cells.first { $0.key == 2 }?.words == "")
    #expect(cells.first { $0.key == 3 }?.words == Part.words.rawValue)
    #expect(cells.first { $0.key == 2 }?.comments.isEmpty == true)
    #expect(cells.first { $0.key == 3 }?.comments.map(\.text) == [Part.comment.rawValue])
  }

  @Test func anAnswerTakenAwayWhileTypedInLeavesTheNextAsItWas() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    desk.makeQuiz()
    try await until { desk.making?.shown.hasQuiz == true }
    let maker = try #require(desk.making).quiz
    try await until {
      await maker.read()
      return maker.shown?.question != nil
    }
    maker.did(.kind, "short")
    maker.did(.answerText, "Oxygen", at: "0")
    maker.did(.answerAdd)
    maker.did(.answerText, "Helium", at: "1")
    await maker.finish()
    try #require(maker.shown?.question?.answers.map(\.text) == ["Oxygen", "Helium"])
    let window = try await shownInWindow(ShortAlone(maker: maker).environment(desk))
    defer { close(window) }
    let box = try await self.box("Oxygen", in: window)
    window.makeFirstResponder(box)
    try #require(box.currentEditor() != nil)
    maker.did(.answerRemove, at: "0")
    try await until { maker.shown?.question?.answers.count == 1 }
    try await Task.sleep(for: .milliseconds(300))
    window.makeFirstResponder(nil)
    try await Task.sleep(for: .milliseconds(300))
    await maker.finish()
    #expect(maker.shown?.question?.answers.map(\.text) == ["Helium"])
  }

  // MARK: In a window

  private func shownInWindow(_ view: some View) async throws -> TestWindow {
    let window = TestWindow(
      contentRect: NSRect(x: 0, y: 0, width: 1100, height: 700), styleMask: .titled, backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentViewController = NSHostingController(rootView: view)
    window.orderBack(nil)
    try await TypingTurn.take(window)
    return window
  }

  private func close(_ window: TestWindow) {
    TypingTurn.end(window)
    window.close()
  }

  private func box(_ words: String, in window: TestWindow) async throws -> NSTextField {
    var found: NSTextField?
    try await until {
      found = window.contentView?.all(NSTextField.self).first { $0.stringValue == words }
      return found != nil
    }
    return try #require(found)
  }
}

/// The rubric's grid, told in turn as its window tells it.
@MainActor @Observable
private final class GridShown {
  private(set) var shown: Rules.EditorShown
  var open: String?
  @ObservationIgnored let turns = FormTurns()
  @ObservationIgnored private let rules: Rules

  init(_ shown: Rules.EditorShown, open: String, _ rules: Rules) {
    (self.shown, self.open, self.rules) = (shown, open, rules)
  }

  func did(_ act: Rules.RubricAct) {
    let last = turns.last
    turns.last = Task {
      await last?.value
      if let now = (try? await rules.rubricWindowDid(act)) ?? nil { shown = now.editor }
    }
  }
}

private struct GridAlone: View {
  @Bindable var grid: GridShown
  @FocusState private var focus: EditorFocus?

  var body: some View {
    EditorGrid(
      shown: grid.shown, isWindow: true, act: grid.did, remove: { _ in }, commenting: $grid.open, focus: $focus
    )
    .environment(\.formTurns, grid.turns)
  }
}

private struct ShortAlone: View {
  let maker: QuizMaker

  var body: some View {
    if let question = maker.shown?.question {
      QuizKindEdit(question: question, maker: maker).environment(\.formTurns, maker.turns)
    }
  }
}
