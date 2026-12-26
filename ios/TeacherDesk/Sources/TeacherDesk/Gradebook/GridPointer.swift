import AppKit
import TeacherKit

/// What the pointer is on in the grid, and the row, column and button it lights there.
extension GridScroll {
  /// What Show dims fades, as on the web.
  func fadeDims() {
    for part in [cells, people] as [NSView] {
      let fade = CATransition()
      (fade.type, fade.duration) = (.fade, Look.durationMicro)
      part.layer?.add(fade, forKey: "dims")
      part.needsDisplay = true
    }
  }

  /// Where a score is on the screen. Nil out of sight.
  func onScreen(_ chosen: Chosen) -> NSRect? {
    guard let window, let place = shown.place(of: chosen) else { return nil }
    let box = cells.box(Int(place.row), Int(place.column))
    guard contentView.bounds.intersects(box) else { return nil }
    return window.convertToScreen(cells.convert(box, to: nil))
  }

  /// What a point in the window is on.
  func hit(_ inWindow: NSPoint) -> GridHit {
    guard !corner.frame.contains(convert(inWindow, from: nil)) else { return .nothing }
    // It lies over a student: what is under it is never what was pressed.
    if footName.frame.contains(convert(inWindow, from: nil)) { return .nothing }
    let onFoot = foot.convert(inWindow, from: nil)
    if foot.bounds.contains(onFoot) {
      return shown.layout.column(at: onFoot.x).map { .score(row: shown.layout.rows, column: $0) } ?? .nothing
    }
    let onNames = people.convert(inWindow, from: nil)
    if people.bounds.contains(onNames), let name = shown.hit(onNames: onNames) { return name }
    let onHeads = heads.convert(inWindow, from: nil)
    if heads.bounds.contains(onHeads) { return shown.hit(onHeads: onHeads) }
    let onCells = cells.convert(inWindow, from: nil)
    return cells.visibleRect.contains(onCells) ? shown.hit(onCells: onCells) : .nothing
  }

  /// Lights the row and the column under the pointer.
  func hover(_ inWindow: NSPoint?) {
    guard !isMenuOpen else { return }
    var marked = marks
    (marked.hoverRow, marked.hoverColumn, marked.onName, marked.onReturn, marked.onTitle) = (nil, nil, nil, nil, nil)
    let on = inWindow.map(hit) ?? .nothing
    if case .name(let row, true) = on { cards.rest(on: name(in: row)) } else { cards.rest(on: nil) }
    if case .score(shown.layout.rows, let column) = on { averages.rest(on: column) } else { averages.rest(on: nil) }
    var heading: Heading?
    switch on {
    case .returns(let piece, _): marked.onReturn = piece
    case .score(let row, let column):
      (marked.hoverRow, marked.hoverColumn) = (row < shown.layout.rows ? row : nil, column)
    case .name(let row, let isOnName): (marked.hoverRow, marked.onName) = (row, isOnName ? .words : .cell)
    case .slanted(let column):
      marked.hoverColumn = column
      heading = column.map { .title($0) }
    case .heading(let column):
      heading = inWindow.map { self.heading(at: heads.convert($0, from: nil), column: column) }
      if case .title(let piece) = heading { marked.onTitle = piece }
    case .nothing: break
    }
    tips.rest(on: heading)
    mark(marked)
  }

  /// Keeps what a menu is on lit until it closes, wherever the pointer goes.
  func hold(row: Int? = nil, column: Int? = nil, onName: GridMarks.OnName? = nil, _ open: () async -> Void) async {
    isMenuOpen = true
    var marked = marks
    (marked.hoverRow, marked.hoverColumn, marked.onName) = (row, column, onName)
    mark(marked)
    await open()
    isMenuOpen = false
    hover(window?.mouseLocationOutsideOfEventStream)
  }
}
