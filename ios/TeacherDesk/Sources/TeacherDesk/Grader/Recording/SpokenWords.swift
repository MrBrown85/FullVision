import AppKit
import SwiftUI

/// The words of a transcript's line: a click plays from there, and dragging over them selects them.
struct SpokenWords: NSViewRepresentable {
  let words: String
  let press: () -> Void
  /// Words in it are selected.
  let select: () -> Void

  func makeNSView(context: Context) -> Line {
    let line = Line(frame: .zero)
    (line.isEditable, line.isSelectable, line.drawsBackground) = (false, true, false)
    (line.font, line.textColor) = (.systemFont(ofSize: Look.textSm), .labelColor)
    line.textContainerInset = .zero
    line.textContainer?.lineFragmentPadding = 0
    line.textContainer?.widthTracksTextView = true
    line.delegate = line
    return line
  }

  func updateNSView(_ line: Line, context: Context) {
    if line.string != words { line.string = words }
    (line.press, line.select) = (press, select)
  }

  func sizeThatFits(_ room: ProposedViewSize, nsView line: Line, context: Context) -> CGSize? {
    let whole = line.attributedString()
    let width = room.width.map { $0.isFinite ? $0 : 400 } ?? 400
    let size = whole.boundingRect(
      with: NSSize(width: max(1, width), height: .greatestFiniteMagnitude),
      options: [.usesLineFragmentOrigin, .usesFontLeading])
    return CGSize(width: width, height: ceil(size.height))
  }

  final class Line: NSTextView, NSTextViewDelegate {
    var press: () -> Void = {}
    var select: () -> Void = {}

    /// It returns once the mouse is up. The end of a drag over words plays nothing.
    override func mouseDown(with event: NSEvent) {
      super.mouseDown(with: event)
      if selectedRange().length == 0 { press() }
    }

    func textViewDidChangeSelection(_ notification: Notification) {
      if selectedRange().length > 0 { select() }
    }

    override func isAccessibilityElement() -> Bool { false }
  }
}
