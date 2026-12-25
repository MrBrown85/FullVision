import AppKit
import SwiftUI

extension View {
  /// A student's line in the list at the left (app/Sidebar.module.css `row`): pale blue when it is the one chosen, with
  /// its `StudentLineName` in blue. `hasEdge` is the blue edge of the one whose report is on screen.
  func studentLine(isChosen: Bool, hasEdge: Bool = false) -> some View {
    modifier(StudentLine(isChosen: isChosen, hasEdge: hasEdge))
  }
}

/// The name in a `studentLine`.
struct StudentLineName: View {
  let name: String
  @Environment(\.isChosenLine) private var isChosen

  init(_ name: String) { self.name = name }

  var body: some View {
    Text(name)
      .font(.system(size: Look.textBase, weight: isChosen ? .semibold : .medium))
      .foregroundStyle(isChosen ? Look.link : Look.text)
      .lineLimit(1)
  }
}

extension EnvironmentValues {
  @Entry fileprivate var isChosenLine = false
}

private struct StudentLine: ViewModifier {
  let isChosen: Bool
  let hasEdge: Bool
  @State private var isOver = false

  func body(content: Content) -> some View {
    content
      .padding(.vertical, Look.space1)
      .environment(\.isChosenLine, isChosen)
      .background { OwnMark() }
      .onHover { isOver = $0 }
      .listRowBackground(
        ZStack(alignment: .leading) {
          isChosen ? Look.activeLight : isOver ? Look.overlayHover : .clear
          if isChosen, hasEdge { Look.active.frame(width: 3) }
        }
        .clipShape(.rect(cornerRadius: Look.radiusSm))
        .padding(.horizontal, 10)
        .animation(Look.easeOut(Look.durationMicro), value: isOver)
      )
  }
}

/// The list still knows which line is chosen, and the arrow keys move it: only the Mac's own mark on it goes.
private struct OwnMark: NSViewRepresentable {
  final class Finder: NSView {
    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      var over = superview
      while let view = over, !(view is NSTableView) { over = view.superview }
      (over as? NSTableView)?.selectionHighlightStyle = .none
    }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
  }

  func makeNSView(context: Context) -> Finder { Finder() }
  func updateNSView(_ view: Finder, context: Context) {}
}
