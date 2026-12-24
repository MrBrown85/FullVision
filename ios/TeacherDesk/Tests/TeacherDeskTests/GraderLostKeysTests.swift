import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What is typed in the Grader after a box in another window has had the keyboard. The tests' app is never the one in
/// front, so each window is told it is, or isn't, in the order macOS tells them.
extension GraderTests {
  /// Report a Problem's box keeps its own editor and never took the Grader's, so its two cases only guard.
  @Test(
    "Back from another window, the box has the keyboard again and the next key goes where the caret was",
    arguments: [true, false], OtherWindow.Kind.allCases)
  func comesBackToItsBox(inComment: Bool, _ kind: OtherWindow.Kind) async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (work, box) = inComment ? (Self.rubric, Grader.Box.comment) : (Self.points, .score)
    let (was, now, caret) = inComment ? ("Good work", "Good0 work", 4) : ("1", "10", 1)
    let cell = try page.at(0, work).cell
    let rules = page.desk.door.rules
    _ = try await inComment ? rules.commentLeft(cell, text: was) : rules.scoreLeft(cell, text: was)
    let next = try await page.saved(1, work)
    let grader = try await page.open(0, work)
    let sheet = try #require(page.sheet)
    grader.focus = .box(box)
    try await until { grader.focus == .box(box) && grader.editor != nil }
    grader.editor?.setSelectedRange(NSRange(location: caret, length: 0))
    #expect(grader.text(in: box) == was)

    let other = try await OtherWindow(kind, after: sheet)
    defer { other.close() }
    if kind != .report { try await until { grader.editor == nil } }
    // SwiftUI tells the Grader a moment later.
    try await page.settle()
    try await other.goBack(to: sheet)
    try await page.settle()

    #expect(grader.focus == .box(box) && grader.editor?.selectedRange() == NSRange(location: caret, length: 0))
    try page.press("0")
    for _ in 0..<100 where grader.text(in: box) != now { try await Task.sleep(for: .milliseconds(20)) }
    #expect(grader.text(in: box) == now)
    #expect(other.words == other.typed)
    await grader.finish()
    let saved = try await page.saved(0, work)
    #expect(inComment ? saved.comment == now : saved.points == 10)
    #expect(try await page.saved(1, work) == next)
  }

  @Test("Back from another window, a click in the comment and a letter add to the words there")
  func clicksInTheCommentAfterwards() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    _ = try await page.desk.door.rules.commentLeft(page.at(0, Self.rubric).cell, text: "Good work")
    let grader = try await page.open(0, Self.rubric)
    let sheet = try #require(page.sheet)
    grader.focus = .box(.comment)
    try await until { grader.editor != nil }
    let field = try #require(grader.editor?.delegate as? NSTextField)
    let other = try await OtherWindow(.cancelled, after: sheet)
    defer { other.close() }
    try await until { grader.editor == nil }
    try await page.settle()
    try await other.goBack(to: sheet)
    try field.click()
    try await page.settle()
    try page.press("7")
    try await until { grader.text(in: .comment).contains("7") }
    #expect(grader.text(in: .comment).replacing("7", with: "") == "Good work")
  }

  @Test("Back from another window, a page with no box in use gives the keyboard to none")
  func comesBackToNoBox() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let sheet = try #require(page.sheet)
    let before = try await page.saved(0, Self.rubric)
    #expect(grader.editor == nil)
    let other = try await OtherWindow(.cancelled, after: sheet)
    defer { other.close() }
    try await other.goBack(to: sheet)
    try await page.settle()
    #expect(grader.editor == nil)
    await grader.finish()
    #expect(try await page.saved(0, Self.rubric) == before)
  }
}

/// Settings with its Change Name, or a window with Report a Problem, come to from the Grader and typed in.
@MainActor
final class OtherWindow {
  /// How it is as the teacher goes back: Change Name still open, or cancelled, or Report a Problem still open.
  enum Kind: CaseIterable { case open, cancelled, report }

  private let kind: Kind
  private let spoken: SpokenWindow
  private let sheet: NSWindow
  private let box: NSView
  /// What its box held once it was typed in.
  private(set) var typed = ""

  init(_ kind: Kind, after left: NSWindow) async throws {
    self.kind = kind
    let desk = try await OneMac().signedIn()
    let spoken = kind == .report ? SpokenWindow(DeskWindow(desk: desk)) : SpokenWindow(DeskSettings(desk: desk))
    self.spoken = spoken
    left.gives(spoken.window)
    if kind == .report {
      desk.isReporting = true
    } else {
      try await until { spoken.canPress("Change Name…") }
      try spoken.press("Change Name…")
    }
    let found = { () -> NSView? in
      let page = spoken.window.attachedSheet?.contentView
      return page?.all(NSTextField.self).first(where: \.isEditable)
        ?? page?.all(NSTextView.self).first(where: \.isEditable)
    }
    try await until { found() != nil }
    sheet = try #require(spoken.window.attachedSheet)
    box = try #require(found())
    spoken.window.gives(sheet)
    sheet.makeFirstResponder(box)
    let event = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: sheet.windowNumber, context: nil, characters: "Z", charactersIgnoringModifiers: "Z",
      isARepeat: false, keyCode: 6)
    NSApplication.shared.sendEvent(try #require(event))
    try await until { self.words.contains("Z") }
    typed = words
  }

  var words: String {
    if let text = box as? NSTextView { return text.string }
    let field = box as? NSTextField
    return field?.currentEditor()?.string ?? field?.stringValue ?? ""
  }

  func goBack(to window: NSWindow) async throws {
    guard kind == .cancelled else { return sheet.gives(window) }
    try spoken.press("Cancel")
    try await until { self.spoken.window.attachedSheet == nil }
    sheet.gives(spoken.window)
    spoken.window.gives(window)
  }

  func close() { spoken.close() }
}

extension NSWindow {
  /// Told as macOS tells them: this one that it is no longer in front, and then the next that it is.
  fileprivate func gives(_ next: NSWindow) {
    resignKey()
    next.becomeKey()
  }
}

extension NSTextField {
  /// A click at the end of its last line. A box waits for the mouse to come up, so that is in the queue already. Nothing
  /// is left there: one event more would end the whole run.
  fileprivate func click() throws {
    let window = try #require(window)
    let at = convert(NSPoint(x: bounds.maxX - 4, y: isFlipped ? bounds.maxY - 8 : 8), to: nil)
    let events = try [NSEvent.EventType.leftMouseDown, .leftMouseUp].map { type in
      try #require(
        NSEvent.mouseEvent(
          with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
          windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1))
    }
    let app = NSApplication.shared
    app.postEvent(events[1], atStart: true)
    app.sendEvent(events[0])
    while app.nextEvent(matching: .any, until: nil, inMode: .default, dequeue: true) != nil {}
  }
}
