import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Results' panel by itself in a window off the screen: the glass column it slides in can't be drawn there.
@MainActor
final class PanelInWindow {
  let window: NSWindow
  private let host: NSView

  init(_ page: GridInWindow, width: CGFloat = 460, height: CGFloat = 1000, look: NSAppearance.Name = .aqua) {
    window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: width, height: height), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: look)
    let (model, desk) = (page.model, page.desk)
    let panel = NSHostingView(
      rootView: ResultsPanel(results: model.results) {
        model.markUnmarked($0, desk)
      } observe: {
        model.observeListed($0, desk)
      }.environment(desk))
    panel.sizingOptions = []
    host = panel
    window.contentView = panel
    window.orderBack(nil)
  }

  func close() { window.close() }

  /// Its buttons, down the panel. SwiftUI draws them, so each is found by the ring it would have with the keyboard on it.
  var buttons: [NSRect] {
    func rings(_ view: NSView) -> [NSView] {
      ("\(type(of: view))" == "_FocusRingView" ? [view] : []) + view.subviews.flatMap(rings)
    }
    return rings(host).map { $0.convert($0.bounds, to: nil) }
  }

  func press(_ button: NSRect) throws {
    for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      let event = NSEvent.mouseEvent(
        with: kind, location: NSPoint(x: button.midX, y: button.midY), modifierFlags: [],
        timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
        eventNumber: 0, clickCount: 1, pressure: 1)
      window.sendEvent(try #require(event))
    }
  }

  func drawn() throws -> Drawn { try Drawn(host, host.bounds) }
}
