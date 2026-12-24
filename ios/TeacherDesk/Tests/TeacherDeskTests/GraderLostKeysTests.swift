import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What is typed in the Grader after a box in another window has had the keyboard. The cause is not known yet.
extension GraderTests {
  /// Not `isIntermittent`: this fails on the day the fault is fixed, and is a normal check from then on.
  @Test(
    "KNOWN FAULT: after a box in another window has had the keyboard, the first key typed in the Grader is lost",
    arguments: [true, false])
  func losesWhatIsTypedAfterAnotherWindow(inComment: Bool) async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (work, box) = inComment ? (Self.rubric, Grader.Box.comment) : (Self.points, .score)
    let (was, now) = inComment ? ("Good work", "Good work7") : ("8", "7")
    let cell = try page.at(0, work).cell
    let rules = page.desk.door.rules
    _ = try await inComment ? rules.commentLeft(cell, text: was) : rules.scoreLeft(cell, text: was)
    let grader = try await page.open(0, work)
    grader.focus = .box(box)
    try await until { grader.focus == .box(box) && grader.editor != nil }
    if inComment { grader.editor?.moveToEndOfDocument(nil) }
    #expect(grader.text(in: box) == was)

    let other = try await OtherBox()
    defer { other.close() }
    try await until { grader.editor == nil }
    // SwiftUI tells the Grader a moment later.
    try await page.settle()
    try page.press("7")
    for _ in 0..<100 where grader.text(in: box) != now { try await Task.sleep(for: .milliseconds(20)) }
    let words = grader.text(in: box)
    #expect(words == was || words == now)
    #expect(other.text.isEmpty && grader.shown.cell == cell && page.sheet != nil)
    withKnownIssue("The first key typed after a box in another window had the keyboard is lost") {
      #expect(words == now)
    }
    await grader.finish()
  }
}

/// A box in a window of its own, as Settings has, with the keyboard in it.
@MainActor
final class OtherBox {
  private let window = NSWindow(
    contentRect: NSRect(x: 0, y: 0, width: 200, height: 60), styleMask: .titled, backing: .buffered, defer: false)

  init() async throws {
    window.isReleasedWhenClosed = false
    window.contentView = NSHostingView(rootView: Typed())
    window.orderBack(nil)
    try await until { self.field != nil }
    window.makeFirstResponder(field)
    try await until { (self.window.firstResponder as? NSTextView)?.window === self.window }
  }

  var text: String { field?.stringValue ?? "" }

  func close() { window.close() }

  private var field: NSTextField? { window.contentView?.all(NSTextField.self).first(where: \.isEditable) }

  private struct Typed: View {
    @State private var text = ""
    var body: some View { TextField("Name", text: $text).padding() }
  }
}
