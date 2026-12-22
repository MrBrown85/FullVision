import AppKit
import TeacherKit

/// The Gradebook's grid, drawn in AppKit: SwiftUI's `Table` can't hold the names still. The sheet scrolls both ways; the
/// names float over its left side and the headings over its top, and the corner sits on both.
final class GridScroll: NSScrollView {
  private(set) var shown: GridShown
  private(set) var marks = GridMarks()
  let cells: CellsPart
  let people: NamesPart
  let heads: HeadsPart
  private let corner: NSView

  /// A cell was clicked, or a screen reader pressed it.
  var onChoose: (Rules.Place) -> Void = { _ in }
  /// An arrow or Tab, by the name the web knows it by, and whether Shift is down.
  var onKey: (String, Bool) -> Void = { _, _ in }
  /// A student's name was clicked.
  var onOpen: (Door.StudentId) -> Void = { _ in }
  /// The column whose slanted title is at a point: so far from the first column's left edge, and so far up from the
  /// titles' foot. The page rules say (model/gridSize.ts, `titleAt`).
  var titleAt: (Double, Double) async -> Int? = { _, _ in nil }
  /// Goes up with every move of the pointer, so an answer about where it was is dropped.
  private var moves = 0

  init(_ shown: GridShown, corner: NSView) {
    self.shown = shown
    self.corner = corner
    cells = CellsPart(shown)
    people = NamesPart(shown)
    heads = HeadsPart(shown)
    super.init(frame: .zero)
    documentView = cells
    (hasHorizontalScroller, hasVerticalScroller) = (true, true)
    (drawsBackground, backgroundColor) = (true, Ink.colour(Look.surface))
    addFloatingSubview(people, for: .horizontal)
    addFloatingSubview(heads, for: .vertical)
    addSubview(corner)
    cells.onPress = { [weak self] place in self?.onChoose(place) }
    contentView.postsBoundsChangedNotifications = true
    NotificationCenter.default.addObserver(
      self, selector: #selector(scrolled), name: NSView.boundsDidChangeNotification, object: contentView)
    place()
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  /// Shows a sheet and what is chosen on it, drawing again only what differs.
  func show(_ new: GridShown, place chosen: Rules.Place?) {
    let old = shown
    if new != old {
      shown = new
      for part in [cells, people, heads] as [GridPart] { part.shown = new }
      cells.access = nil
      if new.layout != old.layout || !redraw(from: old.sheet, to: new.sheet) {
        place()
        for part in [cells, people, heads] as [GridPart] { part.needsDisplay = true }
      }
      cells.refreshTips()
    }
    var marked = marks
    marked.place = chosen
    mark(marked)
  }

  /// Puts every part where the layout says.
  private func place() {
    let layout = shown.layout
    cells.frame = NSRect(origin: .zero, size: layout.size)
    people.frame = NSRect(x: 0, y: layout.head, width: layout.names, height: layout.tall)
    heads.frame = NSRect(x: layout.names, y: 0, width: layout.wide + layout.lean, height: layout.head)
    needsLayout = true
  }

  override func layout() {
    super.layout()
    let layout = shown.layout
    corner.frame = NSRect(
      x: 0, y: isFlipped ? 0 : bounds.height - layout.head, width: layout.names, height: layout.head)
  }

  /// Marks what differs between two sheets laid out alike. False when they differ in more than their cells.
  private func redraw(from old: Rules.Sheet, to new: Rules.Sheet) -> Bool {
    guard old.rows.count == new.rows.count, old.pieces.map(\.assessment) == new.pieces.map(\.assessment) else {
      return false
    }
    let layout = shown.layout
    for (row, (was, now)) in zip(old.rows, new.rows).enumerated() where was != now {
      let strip = NSRect(x: 0, y: CGFloat(row) * layout.row, width: layout.names, height: layout.row)
      if was.student != now.student || was.overall != now.overall { people.setNeedsDisplay(strip) }
      for column in layout.columns.indices {
        let piece = layout.columns[column].piece
        if was.marks[piece] != now.marks[piece] || was.scores[column] != now.scores[column] {
          cells.setNeedsDisplay(cells.box(row, column))
        }
      }
    }
    let (was, now) = (old.pieces.flatMap(\.columns), new.pieces.flatMap(\.columns))
    for column in now.indices where was[column] != now[column] { cells.setNeedsDisplay(cells.box(layout.rows, column)) }
    if old.classOverall != new.classOverall {
      people.setNeedsDisplay(NSRect(x: 0, y: layout.tall - layout.row, width: layout.names, height: layout.row))
    }
    if old.pieces != new.pieces { heads.needsDisplay = true }
    return true
  }

  /// Takes what the pointer and the keyboard are on, and draws again the rows and columns that changes.
  private func mark(_ new: GridMarks) {
    let old = marks
    guard new != old else { return }
    marks = new
    for part in [cells, people, heads] as [GridPart] { part.marks = new }
    let layout = shown.layout
    let rows = Set([old.hoverRow, new.hoverRow, old.place.map { Int($0.row) }, new.place.map { Int($0.row) }])
    for case let row? in rows where old.hoverRow != new.hoverRow || old.place != new.place {
      let top = CGFloat(row) * layout.row
      people.setNeedsDisplay(NSRect(x: 0, y: top, width: layout.names, height: layout.row))
      cells.setNeedsDisplay(
        NSRect(x: 0, y: layout.head + top - 1, width: layout.size.width, height: layout.row + 2))
    }
    guard old.hoverColumn != new.hoverColumn else { return }
    for case let column? in [old.hoverColumn, new.hoverColumn] where layout.columns.indices.contains(column) {
      let at = layout.columns[column]
      cells.setNeedsDisplay(NSRect(x: layout.names + at.left, y: 0, width: at.width, height: layout.size.height))
      // A slanted title leans over the columns to its right.
      heads.setNeedsDisplay(NSRect(x: at.left, y: 0, width: at.width + layout.lean, height: layout.head))
    }
    if new.place != old.place, let place = new.place { reveal(place) }
    if new.place != old.place { NSAccessibility.post(element: cells, notification: .selectedCellsChanged) }
  }

  /// Scrolls just far enough to bring a cell out from under the names, the headings and the edges.
  private func reveal(_ place: Rules.Place) {
    let (layout, clip) = (shown.layout, contentView.bounds)
    var origin = clip.origin
    let (row, column) = (Int(place.row), Int(place.column))
    if layout.columns.indices.contains(column) {
      let box = cells.box(row, column)
      if box.minX < clip.minX + layout.names {
        origin.x = box.minX - layout.names
      } else if box.maxX > clip.maxX {
        origin.x = box.maxX - clip.width
      }
    }
    let top = layout.head + CGFloat(row) * layout.row
    if top < clip.minY + layout.head {
      origin.y = top - layout.head
    } else if top + layout.row > clip.maxY {
      origin.y = top + layout.row - clip.height
    }
    guard origin != clip.origin else { return }
    contentView.scroll(to: origin)
    reflectScrolledClipView(contentView)
  }

  // MARK: The pointer

  /// What a point in the window is on.
  enum Hit: Equatable {
    case score(row: Int, column: Int)
    case name(row: Int, isOnName: Bool)
    case heading(column: Int)
    /// On the slanted titles, which lean over the columns to their right.
    case slanted(x: CGFloat, up: CGFloat)
    case nothing
  }

  func hit(_ inWindow: NSPoint) -> Hit {
    let layout = shown.layout
    guard !corner.frame.contains(convert(inWindow, from: nil)) else { return .nothing }
    let onNames = people.convert(inWindow, from: nil)
    if people.bounds.contains(onNames), let row = layout.row(at: onNames.y), row < layout.rows {
      let box = NSRect(x: 0, y: CGFloat(row) * layout.row, width: layout.names, height: layout.row)
      return .name(row: row, isOnName: GridNames.isOnName(onNames, shown.sheet.rows[row], in: box))
    }
    let onHeads = heads.convert(inWindow, from: nil)
    if heads.bounds.contains(onHeads) {
      if layout.isScores { return .slanted(x: onHeads.x, up: layout.head - 2 - onHeads.y) }
      return layout.column(at: onHeads.x).map { .heading(column: $0) } ?? .nothing
    }
    let onCells = cells.convert(inWindow, from: nil)
    guard cells.visibleRect.contains(onCells), let row = layout.row(at: onCells.y - layout.head),
      let column = layout.column(at: onCells.x - layout.names)
    else { return .nothing }
    return .score(row: row, column: column)
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    trackingAreas.forEach(removeTrackingArea)
    let watched: NSTrackingArea.Options = [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect]
    addTrackingArea(NSTrackingArea(rect: .zero, options: watched, owner: self))
  }

  override func mouseMoved(with event: NSEvent) { hover(event.locationInWindow) }
  override func mouseExited(with event: NSEvent) { hover(nil) }

  /// Lights the row and the column under the pointer.
  private func hover(_ inWindow: NSPoint?) {
    var marked = marks
    switch inWindow.map(hit) ?? .nothing {
    case .score(let row, let column):
      (marked.hoverRow, marked.hoverColumn) = (row < shown.layout.rows ? row : nil, column)
    case .name(let row, _): (marked.hoverRow, marked.hoverColumn) = (row, nil)
    case .heading(let column): (marked.hoverRow, marked.hoverColumn) = (nil, column)
    case .slanted(let x, let up): return lightTitle(x, up)
    case .nothing: (marked.hoverRow, marked.hoverColumn) = (nil, nil)
    }
    moves += 1
    mark(marked)
  }

  /// Lights the column whose slanted title the pointer is on, once the page rules have said which.
  private func lightTitle(_ x: CGFloat, _ up: CGFloat) {
    moves += 1
    let asked = moves
    Task { [weak self] in
      guard let self else { return }
      let column = await titleAt(x, up)
      guard asked == moves else { return }
      var marked = marks
      (marked.hoverRow, marked.hoverColumn) = (nil, column)
      mark(marked)
    }
  }

  @objc private func scrolled() {
    // The sheet has moved under a pointer that has not.
    if marks.hoverRow != nil || marks.hoverColumn != nil { hover(window?.mouseLocationOutsideOfEventStream) }
    NSObject.cancelPreviousPerformRequests(withTarget: self, selector: #selector(settled), object: nil)
    perform(#selector(settled), with: nil, afterDelay: 0.15)
  }

  @objc private func settled() { cells.refreshTips() }

  override func mouseDown(with event: NSEvent) {
    window?.makeFirstResponder(self)
    switch hit(event.locationInWindow) {
    case .score(let row, let column) where row < shown.layout.rows:
      onChoose(Rules.Place(row: Double(row), column: Double(column)))
    case .name(let row, true):
      onOpen(shown.sheet.rows[row].student.id)
    case .name(let row, false):
      onChoose(Rules.Place(row: Double(row), column: Double(GridLayout.name)))
    default:
      super.mouseDown(with: event)
    }
  }

  // MARK: The keyboard

  override var acceptsFirstResponder: Bool { true }

  /// The keys that move through the grid, by the names the page rules know them by (model/moves.ts).
  private static let keys: [UInt16: String] = [
    123: "ArrowLeft", 124: "ArrowRight", 125: "ArrowDown", 126: "ArrowUp", 48: "Tab",
  ]

  override func keyDown(with event: NSEvent) {
    let held = event.modifierFlags.intersection([.command, .control, .option])
    guard held.isEmpty, let key = Self.keys[event.keyCode] else { return super.keyDown(with: event) }
    onKey(key, event.modifierFlags.contains(.shift))
  }

  /// Tab has gone past the end of a row: the keyboard goes on to what is after the grid, or before it.
  func leave(back: Bool) {
    if back { window?.selectPreviousKeyView(self) } else { window?.selectNextKeyView(self) }
  }

  override func becomeFirstResponder() -> Bool {
    needsDisplay = true
    return true
  }
}
