import AppKit
import SwiftUI
import TeacherKit

/// The Overview alone over the whole screen, to turn toward a student: the menu bar, the header and its tags are behind it.
/// Escape or its own button puts it away.
@MainActor
final class FullScreenOverview {
  private final class Window: NSWindow {
    var leave: () -> Void = {}
    // A window with no title bar takes no keyboard unless it says so.
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
    override func cancelOperation(_ sender: Any?) { leave() }
  }

  private(set) var window: NSWindow?

  /// Over the screen the page is on.
  func open(_ model: StudentModel, over page: NSWindow?) {
    guard window == nil, let student = model.shown?.student, let screen = page?.screen ?? NSScreen.main else { return }
    let window = Window(contentRect: screen.frame, styleMask: .borderless, backing: .buffered, defer: false)
    window.leave = { [weak self] in self?.close() }
    window.isReleasedWhenClosed = false
    // Over the menu bar and the Dock.
    window.level = NSWindow.Level(rawValue: NSWindow.Level.mainMenu.rawValue + 1)
    window.collectionBehavior = [.fullScreenAuxiliary, .moveToActiveSpace]
    window.appearance = page?.effectiveAppearance
    let shown = AloneOverview(model: model, studentId: student.id) { [weak self] in self?.close() }
    window.contentView = NSHostingView(rootView: shown.deskLook().environment(model.desk))
    window.setFrame(screen.frame, display: true)
    window.makeKeyAndOrderFront(nil)
    self.window = window
  }

  func close() {
    window?.orderOut(nil)
    window?.close()
    window = nil
  }
}

/// What Full Screen shows. It goes when the page is on another student.
struct AloneOverview: View {
  let model: StudentModel
  let studentId: Door.StudentId
  let leave: () -> Void

  var body: some View {
    ScrollViewReader { scroll in
      ScrollView {
        OverviewRead(model: model, studentId: studentId) { tab in
          OverviewPart(
            tab: tab, model: model, studentId: studentId,
            scroll: { place, at in withAnimation { scroll.scrollTo(place, anchor: at) } }, fullScreen: leave)
        }
        .font(.system(size: Look.textMd))
        .padding(Look.space8)
        .frame(maxWidth: 1600)
        .frame(maxWidth: .infinity)
      }
    }
    .environment(\.overviewSizes, OverviewSizes(isFull: true))
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .onChange(of: model.shown?.student.id) { _, now in if now != studentId { leave() } }
  }
}
