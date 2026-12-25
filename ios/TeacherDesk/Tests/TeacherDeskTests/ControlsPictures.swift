import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Each shared part in each of its states, to lay beside the web's stories (ui/*.stories.tsx). A picture has its story's
/// name: `button-main--resting-hover.png`. They are made only when `FV_PICTURES` names a folder.
@MainActor @Suite(.inTime)
struct ControlsPictures {
  nonisolated static let looks = [NSAppearance.Name.aqua, .darkAqua]
  let all = GradebookPictures()

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesButtons(_ look: NSAppearance.Name) async throws {
    try await takeButton("main", "Create Assessment", .main, look)
    try await takeButton("tinted", "Save and Create Another", .tinted, look)
    try await takeButton("outline", "Save as Draft", .outline, look)
    try await takeButton("danger", "Delete", .danger, look)
    try await takeButton("link", "Clear All", .link, look)
    try await take("button--every-size", look) {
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

  private func takeButton(
    _ name: String, _ words: String, _ kind: DeskButton.Kind, _ look: NSAppearance.Name
  ) async throws {
    let style = DeskButton(kind: kind)
    try await takeStates("button-\(name)--resting", look) { Button(words) {}.buttonStyle(style) }
    try await take("button-\(name)--resting-pressed", look) {
      DeskButtonFace(kind: kind, isPressed: true) { Text(words) }
    }
    try await take("button-\(name)--disabled", look) { Button(words) {}.buttonStyle(style).disabled(true) }
  }

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesSegments(_ look: NSAppearance.Name) async throws {
    try await takeStates("segments--tabs", look, at: 0.75) { views }
    try await take("segments--toggles-with-counts", look) { counted() }
    try await take("segments--on-two-lines", look) { counted(wraps: true).frame(width: 200) }
    try await take("segments--acount-of-none", look) {
      Segments("Show", selection: .constant(0)) {
        Text("All").tag(0)
        HStack(spacing: 6) {
          Text("Open Concerns")
          SegmentCount(count: 0, tone: .amber, hidesNone: true)
        }
        .tag(1)
      }
    }
    try await take("segments--off", look) { views.disabled(true) }
    try await take("segments--small", look) { views.controlSize(.small) }
  }

  private var views: some View {
    Segments("View Mode", selection: .constant(0)) {
      Text("Scores").tag(0)
      Text("Competencies").tag(1)
    }
  }

  private func counted(wraps: Bool = false) -> some View {
    Segments("Show", selection: .constant(1), wraps: wraps) {
      Text("All").tag(0)
      HStack(spacing: 6) {
        Text("To Grade")
        SegmentCount(count: 4, holdsTwo: true)
      }
      .tag(1)
      HStack(spacing: 6) {
        Text("To Return")
        SegmentCount(count: 12, tone: .amber)
      }
      .tag(2)
    }
  }

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesBoxesToTypeIn(_ look: NSAppearance.Name) async throws {
    try await takeStates("field--empty", look, types: true) { field("").controlSize(.large) }
    try await take("field--filled", look) { field("teacher@school.ca").controlSize(.large) }
    try await take("field--problem", look) {
      field("teacher@school").textFieldStyle(.house(isWrong: true)).controlSize(.large)
    }
    try await take("field--password", look) {
      SecureField("Password", text: .constant("example")).frame(width: 260).controlSize(.large)
    }
    try await take("field-regular--filled", look) { field("teacher@school.ca") }
    try await take("field-small--filled", look) { field("teacher@school.ca").controlSize(.small) }
    try await take("field-regular--disabled", look) { field("teacher@school.ca").disabled(true) }
    try await takeStates("search-box--empty", look, types: true) { search("") }
    try await take("search-box--filled", look) { search("Mateo") }
  }

  private func field(_ text: String) -> some View {
    TextField("Email", text: .constant(text), prompt: Text("you@school.ca")).frame(width: 260)
  }
  private func search(_ text: String) -> some View {
    SearchField(label: "Search Students", hint: "Search…", text: .constant(text)).frame(width: 228)
  }

  @Test(.enabled(if: GradebookPictures.folder != nil), arguments: looks)
  func takesCards(_ look: NSAppearance.Name) async throws {
    try await take("card--with-atitle", look) { Card(title: "Class Details") { Text("Room 204") }.frame(width: 360) }
    try await take("paper--plain", look) { Text("Room 204").padding(Look.space4).modifier(Paper()) }
    try await take("paper--mac-look", look) { Text("Room 204").padding(Look.space4).modifier(Paper()).macLook() }
    let words = "3 blank cells marked Missing for Mateo Cruz"
    try await take("undo-message--with-undo", look, after: .milliseconds(700)) { UndoMessage(words: words) {} }
    try await take("undo-message--words-only", look, after: .milliseconds(700)) {
      UndoMessage(words: "Taking back from Mateo", undo: nil)
    }
  }

  /// At rest, under the pointer, and with the keyboard on it.
  func takeStates(
    _ name: String, _ look: NSAppearance.Name, types: Bool = false, at across: Double = 0.5,
    @ViewBuilder _ part: () -> some View
  ) async throws {
    try await take(name, look, part)
    try await take(name + "-hover", look, over: across, part)
    try await take(name + "-focused", look, isFocused: true, types: types, part)
  }

  /// One part on the page's grey, as big as it is, with 16 round it as the web's has. By night it goes in `dark/`.
  func take(
    _ name: String, _ look: NSAppearance.Name, over: Double? = nil, isFocused: Bool = false, types: Bool = false,
    after wait: Duration = .milliseconds(200), opens: Bool = false, @ViewBuilder _ part: () -> some View
  ) async throws {
    let view = part().labelsHidden().fixedSize().padding(Look.space4).background(Look.bg).deskLook()
    let screen = NSHostingController(rootView: view)
    let window = TestWindow(
      contentRect: NSRect(origin: NSPoint(x: -9000, y: 0), size: screen.view.fittingSize), styleMask: .borderless,
      backing: .buffered, defer: false)
    defer { window.close() }
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: look)
    window.contentViewController = screen
    window.orderBack(nil)
    window.makeFirstResponder(nil)
    try await Task.sleep(for: wait)
    if isFocused {
      try await TypingTurn.take(window)
      if types { window.makeFirstResponder(screen.view.firstBox) } else { window.selectNextKeyView(nil) }
      try await Task.sleep(for: .milliseconds(400))
    }
    if let over {
      try window.rest(at: NSPoint(x: window.frame.width * over, y: window.frame.height / 2))
      try await Task.sleep(for: .milliseconds(300))
    }
    try FileManager.default.createDirectory(
      at: try #require(GradebookPictures.folder).appending(path: "dark"), withIntermediateDirectories: true)
    if opens {
      let middle = NSPoint(x: window.frame.width / 2, y: window.frame.height / 2)
      for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
        window.sendEvent(try window.mouse(kind, at: middle, 1))
      }
      try await Task.sleep(for: .milliseconds(300))
    }
    let shown = opens ? try #require(window.childWindows?.first) : window
    try all.take(shown, look == .aqua ? name : "dark/" + name)
    if isFocused { TypingTurn.end(window) }
  }
}

extension NSView {
  fileprivate var firstBox: NSTextField? {
    (self as? NSTextField).flatMap { $0.isEditable ? $0 : nil } ?? subviews.lazy.compactMap(\.firstBox).first
  }
}

extension NSWindow {
  /// The pointer comes to rest here, for what lights under it.
  fileprivate func rest(at: NSPoint) throws {
    let move = try mouse(.mouseMoved, at: at, 0)
    contentView?.mouseEntered(with: move)
    contentView?.mouseMoved(with: move)
  }
}
