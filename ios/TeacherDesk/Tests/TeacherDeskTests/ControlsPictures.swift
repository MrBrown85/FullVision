import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Each shared part in each of its states, to lay beside the web's stories (ui/*.stories.tsx). The pictures are named for
/// the part and the state: `Button-main-hover-aqua.png`. They are made only when `FV_PICTURES` names a folder.
@MainActor @Suite(.inTime)
struct ControlsPictures {
  static let looks = [NSAppearance.Name.aqua, .darkAqua]
  let all = GradebookPictures()

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesButtons(_ look: NSAppearance.Name) async throws {
    let kinds: [(String, DeskButton.Kind)] = [
      ("main", .main), ("tinted", .tinted), ("outline", .outline), ("danger", .danger), ("link", .link),
    ]
    for (name, kind) in kinds {
      let button = DeskButton(kind: kind)
      try await take("Button-\(name)", look) { Button("New Assessment") {}.buttonStyle(button) }
      try await take("Button-\(name)-disabled", look) { Button("New Assessment") {}.buttonStyle(button).disabled(true) }
      try await take("Button-\(name)-pressed", look) {
        DeskButtonFace(kind: kind, isPressed: true) { Text("New Assessment") }
      }
      try await take("Button-\(name)-hover", look, over: true) { Button("New Assessment") {}.buttonStyle(button) }
    }
    try await take("Button-kinds", look) {
      VStack(alignment: .leading, spacing: Look.space3) {
        ForEach([ControlSize.mini, .small, .regular, .large, .extraLarge], id: \.self) { size in
          HStack(spacing: Look.space2) {
            Button("Save") {}.buttonStyle(.main)
            Button("Save as Draft") {}.buttonStyle(.tinted)
            Button("Cancel") {}
            Button("Add File", systemImage: "paperclip") {}
            Button("More", systemImage: "ellipsis") {}.labelStyle(.iconOnly)
            Button("Close", systemImage: "xmark") {}.labelStyle(.iconOnly).buttonStyle(.quiet)
            Button("Done") {}.keyboardShortcut(.defaultAction)
            Button("Delete", role: .destructive) {}
          }
          .controlSize(size)
        }
      }
    }
  }

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesSegments(_ look: NSAppearance.Name) async throws {
    try await take("Segments-Tabs", look) {
      Segments("View Mode", selection: .constant(0)) {
        Text("Scores").tag(0)
        Text("Competencies").tag(1)
      }
    }
    try await take("Segments-TogglesWithCounts", look) {
      Segments("Show", selection: .constant(1)) { counted(4, 12) }
    }
    try await take("Segments-OnTwoLines", look) {
      Segments("Show", selection: .constant(1), wraps: true) { counted(4, 12) }.frame(width: 200)
    }
    try await take("Segments-ACountOfNone", look) {
      Segments("Show", selection: .constant(0)) {
        Text("All").tag(0)
        HStack(spacing: 6) {
          Text("Open Concerns")
          CountBadge(count: 0, tone: .amber, hidesNone: true)
        }
        .tag(1)
      }
    }
    try await take("Segments-Off", look) {
      Segments("View Mode", selection: .constant(0)) {
        Text("Scores").tag(0)
        Text("Competencies").tag(1)
      }
      .disabled(true)
    }
    try await take("Segments-Small", look) {
      Segments("View Mode", selection: .constant(0)) {
        Text("Scores").tag(0)
        Text("Competencies").tag(1)
      }
      .controlSize(.small)
    }
    try await take("Segments-named", look, hidesNames: false) {
      Segments("Group By", selection: .constant("c")) {
        ForEach(["a", "b", "c"], id: \.self) { Text("Choice \($0)").tag($0) }
      }
    }
  }

  @ViewBuilder private func counted(_ grade: Int, _ give: Int) -> some View {
    Text("All").tag(0)
    HStack(spacing: 6) {
      Text("To Grade")
      CountBadge(count: grade, holdsTwo: true)
    }
    .tag(1)
    HStack(spacing: 6) {
      Text("To Return")
      CountBadge(count: give, tone: .amber)
    }
    .tag(2)
  }

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesBoxesToTypeIn(_ look: NSAppearance.Name) async throws {
    for (name, size) in [("", ControlSize.regular), ("-large", .large), ("-small", .small)] {
      try await take("Field\(name)", look) { field("Unit 4 Quiz").controlSize(size) }
    }
    try await take("Field-empty", look) { field("") }
    try await take("Field-disabled", look) { field("Unit 4 Quiz").disabled(true) }
    try await take("Field-error", look) { field("Unit 4 Quiz").textFieldStyle(.house(isWrong: true)) }
    try await take("Field-focused", look, types: true) { field("Unit 4 Quiz") }
    try await take("Field-password", look) {
      SecureField("Password", text: .constant("longer-1")).frame(width: 260).controlSize(.large)
    }
    try await take("SearchBox", look) { search("") }
    try await take("SearchBox-filled", look) { search("river") }
    try await take("SearchBox-focused", look, types: true) { search("river") }
  }

  private func field(_ text: String) -> some View {
    TextField("Title", text: .constant(text), prompt: Text("Title")).frame(width: 260)
  }
  private func search(_ text: String) -> some View {
    SearchField(label: "Search", hint: "Search Students", text: .constant(text)).frame(width: 260)
  }

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesCards(_ look: NSAppearance.Name) async throws {
    try await take("Card", look) {
      Card(title: "Grading System") { Text("Proficiency, with + and −") }.frame(width: 360)
    }
    try await take("Paper", look) { Text("A paper on the page").padding(Look.space4).modifier(Paper()) }
    try await take("Paper-edge", look) {
      Text("A paper on the page").padding(Look.space4).modifier(Paper(hasEdge: true))
    }
    try await take("UndoMessage", look, after: .milliseconds(700)) { UndoMessage(words: "Graded B+") {} }
    try await take("UndoMessage-words", look, after: .milliseconds(700)) {
      UndoMessage(words: "List copied", undo: nil)
    }
  }

  /// One part on the page's grey, as big as it is, with 24 round it as a story has.
  private func take(
    _ name: String, _ look: NSAppearance.Name, over: Bool = false, types: Bool = false, hidesNames: Bool = true,
    after wait: Duration = .milliseconds(200), @ViewBuilder _ part: () -> some View
  ) async throws {
    let view = part().labelsVisibility(hidesNames ? .hidden : .automatic).padding(Look.space6).background(Look.bg)
      .deskLook()
    let screen = NSHostingController(rootView: view)
    let window = TestWindow(
      contentRect: NSRect(origin: NSPoint(x: -9000, y: 0), size: screen.view.fittingSize), styleMask: .borderless,
      backing: .buffered, defer: false)
    defer { window.close() }
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: look)
    window.contentViewController = screen
    window.orderBack(nil)
    if !types { window.makeFirstResponder(nil) }
    try await Task.sleep(for: wait)
    if types {
      try await TypingTurn.take(window)
      window.makeFirstResponder(screen.view.firstBox)
      try await Task.sleep(for: .milliseconds(400))
    }
    if over { try window.pointer(at: NSPoint(x: window.frame.width / 2, y: window.frame.height / 2)) }
    if over { try await Task.sleep(for: .milliseconds(300)) }
    try all.take(window, "controls/\(name)-\(look.rawValue)")
    if types { TypingTurn.end(window) }
  }
}

extension NSView {
  fileprivate var firstBox: NSTextField? {
    (self as? NSTextField).flatMap { $0.isEditable ? $0 : nil } ?? subviews.lazy.compactMap(\.firstBox).first
  }
}

extension NSWindow {
  /// The pointer comes to rest here, for what lights under it.
  fileprivate func pointer(at: NSPoint) throws {
    let enter = NSEvent.enterExitEvent(
      with: .mouseEntered, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: windowNumber, context: nil, eventNumber: 0, trackingNumber: 0, userData: nil)
    contentView?.mouseEntered(with: try #require(enter))
    contentView?.mouseMoved(with: try mouse(.mouseMoved, at: at, 0))
  }
}
