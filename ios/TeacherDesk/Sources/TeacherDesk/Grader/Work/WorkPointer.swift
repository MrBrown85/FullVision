import AppKit
import TeacherKit

/// What the pointer does on the pages: moves the work, opens a page of Side by Side, or marks with the tool in hand.
@MainActor
final class WorkPointer {
  private enum Press {
    case moving(from: NSPoint, at: NSPoint, sheet: SheetView?, hasMoved: Bool)
    case marking(SheetView)
  }

  private unowned let sheets: WorkDocument
  private var press: Press?
  private var look: WorkLook { sheets.look }

  init(_ sheets: WorkDocument) { self.sheets = sheets }

  func down(_ event: NSEvent) {
    // Another note's box takes the keyboard from the work, not from the last one's box, which goes as it opens.
    if sheets.pane?.isWriting != true || (look.isDown && !look.isHand && look.tool == .note) { sheets.takeKeyboard() }
    let place = sheets.convert(event.locationInWindow, from: nil)
    let sheet = sheets.pages.last { $0.frame.contains(place) }
    if let sheet, look.isDown, !look.isHand {
      press = .marking(sheet)
      look.press(on: sheet, at: sheet.place(of: event.locationInWindow))
    } else if let pane = sheets.pane {
      let from = pane.contentView.bounds.origin
      press = .moving(from: from, at: event.locationInWindow, sheet: sheet, hasMoved: false)
    }
  }

  func move(_ event: NSEvent) {
    switch press {
    case .marking(let sheet): look.draw(to: sheet.place(of: event.locationInWindow))
    case .moving(let from, let at, let sheet, let hasMoved):
      let moved = NSSize(width: event.locationInWindow.x - at.x, height: at.y - event.locationInWindow.y)
      guard hasMoved || max(abs(moved.width), abs(moved.height)) >= 4 else { return }
      if !hasMoved { NSCursor.closedHand.set() }
      press = .moving(from: from, at: at, sheet: sheet, hasMoved: true)
      sheets.pane?.move(from: from, by: moved)
    case nil: break
    }
  }

  func up() {
    switch press {
    case .marking: look.lift()
    // A press that hardly moved is a click.
    case .moving(_, _, let sheet, false) where !look.isHand: sheet?.opens?()
    case .moving, nil: sheets.window?.invalidateCursorRects(for: sheets)
    }
    press = nil
  }
}
