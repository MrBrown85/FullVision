import AppKit
import TeacherKit

/// The Gradebook's grid, drawn in AppKit: SwiftUI's `Table` can't hold the names still. The sheet scrolls both ways; the
/// names float over its left side and the headings over its top, and the corner sits on both.
final class GridScroll: NSScrollView, NSUserInterfaceValidations {
  /// The page it is on: every press goes to it.
  let model: GradebookModel
  private(set) var shown: GridShown
  private(set) var marks = GridMarks()
  private var chosen: Chosen?
  let cells: CellsPart
  let people: NamesPart
  let heads: HeadsPart
  let corner: NSView
  let edges: [GridEdge]
  lazy var menus = GridMenus(self)
  /// A click on a title, waiting to be the first of two.
  var clicked: Task<Void, Never>?
  /// A menu is open: what it is on stays lit, wherever the pointer goes.
  var isMenuOpen = false
  lazy var cards = nameCards()
  lazy var tips = headingTips()
  lazy var averages = averageCards()
  /// What opened Class Results: the part of the grid that had the keyboard then, which has it back when they close.
  weak var opener: NSResponder?
  var field: ScoreField?
  var bubble: TipBubble?
  var picker: LineMenu?
  /// Keys pressed while the last one is still being answered. They wait their turn, and go to the box if one opens.
  var waiting: [GridKey] = []
  var isBusy = false
  /// The page takes no changes: it scrolls, and that is all. The keyboard comes back with it, as it does on the web.
  var isLocked = false { didSet { if isLocked != oldValue { lockChanged() } } }
  var hadKeyboard: NSView?
  /// The room it had when it was last laid out.
  private var room = NSSize.zero

  init(_ shown: GridShown, _ model: GradebookModel, corner: NSView) {
    self.model = model
    self.shown = shown
    self.corner = corner
    cells = CellsPart(shown)
    people = NamesPart(shown)
    heads = HeadsPart(shown)
    edges = [GridEdge(.names, model), GridEdge(.titles, model)]
    super.init(frame: .zero)
    documentView = cells
    (hasHorizontalScroller, hasVerticalScroller) = (true, true)
    (drawsBackground, backgroundColor) = (true, Ink.colour(Look.surface))
    addFloatingSubview(people, for: .horizontal)
    addFloatingSubview(heads, for: .vertical)
    addSubview(corner)
    edges.forEach(addSubview)
    contentView.postsBoundsChangedNotifications = true
    NotificationCenter.default.addObserver(
      self, selector: #selector(scrolled), name: NSView.boundsDidChangeNotification, object: contentView)
    for part in parts { part.grid = self }
    model.leaveBox = { [weak self] in self?.field?.leave() }
    model.onScreen = { [weak self] in self?.onScreen($0) }
    model.isAnswering = { [weak self] in self?.isBusy ?? false }
    model.results.giveBack = { [weak self] in self?.window?.makeFirstResponder(self?.opener) }
    // A page with a score still on its way is kept by the save itself, so this need not hold it.
    model.desk.finish = { [weak model] in await model?.finish() }
    place()
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  private var parts: [GridPart] { [cells, people, heads] }

  /// Shows a sheet and what lies over it, drawing again only what differs.
  func show(_ new: GridShown, over: GridOver) {
    let old = shown
    if new != old {
      shown = new
      for part in parts { part.shown = new }
      cells.access = nil
      if new.layout != old.layout || !redraw(from: old.sheet, to: new.sheet) {
        place()
        for part in parts { part.needsDisplay = true }
      }
      cells.refreshTips()
      people.refreshTips()
      cards.changed(name(in:))
      tips.close()
      averages.close()
      showNewest()
    }
    var marked = marks
    (marked.preview, marked.openOn) = (over.preview, over.openOn)
    (marked.place, marked.typing) = (new.place(of: over.chosen), new.place(of: over.box.map { .score($0.at) }))
    mark(marked)
    // A row that moves does not take the page with it: only another cell chosen is brought on screen.
    if over.chosen != chosen {
      chosen = over.chosen
      chose(marks.place)
    }
    lay(over)
  }

  /// An assessment just made is brought into view once, wherever the sort puts it.
  private func showNewest() {
    guard let made = model.desk.newest,
      let column = shown.layout.columns.firstIndex(where: { shown.sheet.pieces[$0.piece].assessment.id == made })
    else { return }
    model.desk.newest = nil
    reveal(row: nil, column: column)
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
    placeEdges()
    cells.refreshTips()
    people.refreshTips()
    keepInView(from: room)
    room = contentView.bounds.size
  }

  /// Takes what the pointer and the keyboard are on, and draws again the rows and columns that changes.
  func mark(_ new: GridMarks) {
    let old = marks
    guard new != old else { return }
    marks = new
    for part in parts { part.marks = new }
    if old.preview != new.preview { (cells.needsDisplay, people.needsDisplay) = (true, true) }
    let layout = shown.layout
    if old.average != new.average || old.openOn != new.openOn {
      let foot = layout.head + layout.tall - layout.row
      cells.setNeedsDisplay(NSRect(x: 0, y: foot, width: layout.size.width, height: layout.row))
    }
    for case let at? in [old.typing, new.typing] where old.typing != new.typing {
      cells.setNeedsDisplay(cells.box(Int(at.row), Int(at.column)))
    }
    let rows = Set([old.hoverRow, new.hoverRow, old.place.map { Int($0.row) }, new.place.map { Int($0.row) }])
    let isSame =
      old.hoverRow == new.hoverRow && old.onName == new.onName && old.place == new.place
      && old.hasKeyboard == new.hasKeyboard
    for case let row? in rows where !isSame {
      let top = CGFloat(row) * layout.row
      people.setNeedsDisplay(NSRect(x: 0, y: top, width: layout.names, height: layout.row))
      cells.setNeedsDisplay(
        NSRect(x: 0, y: layout.head + top - 1, width: layout.size.width, height: layout.row + 2))
    }
    markHeadings(from: old, to: new)
    guard old.hoverColumn != new.hoverColumn else { return }
    for case let column? in [old.hoverColumn, new.hoverColumn] where layout.columns.indices.contains(column) {
      let at = layout.columns[column]
      cells.setNeedsDisplay(NSRect(x: layout.names + at.left, y: 0, width: at.width, height: layout.size.height))
      // A slanted title leans over the columns to its right.
      heads.setNeedsDisplay(NSRect(x: at.left, y: 0, width: at.width + layout.lean, height: layout.head))
    }
  }

  private func markHeadings(from old: GridMarks, to new: GridMarks) {
    for case let piece? in [old.onReturn, new.onReturn] where old.onReturn != new.onReturn {
      if let button = GridHeadings.returnBox(shown, at: piece) { heads.setNeedsDisplay(button) }
    }
    for case let piece? in [old.onTitle, new.onTitle] where old.onTitle != new.onTitle {
      heads.setNeedsDisplay(shown.box(of: .title(piece)))
    }
  }

  // MARK: The pointer

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    trackingAreas.forEach(removeTrackingArea)
    let watched: NSTrackingArea.Options = [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect]
    addTrackingArea(NSTrackingArea(rect: .zero, options: watched, owner: self))
  }

  override func mouseMoved(with event: NSEvent) { hover(event.locationInWindow) }
  override func mouseExited(with event: NSEvent) { hover(nil) }

  @objc private func scrolled() {
    // The sheet has moved under a pointer that has not.
    if marks.hoverRow != nil || marks.hoverColumn != nil { hover(window?.mouseLocationOutsideOfEventStream) }
    placeBubble()
    tips.close()
    averages.close()
    NSObject.cancelPreviousPerformRequests(withTarget: self, selector: #selector(settled), object: nil)
    perform(#selector(settled), with: nil, afterDelay: 0.15)
  }

  @objc private func settled() { cells.refreshTips() }

  override func rightMouseDown(with event: NSEvent) {
    if isLocked { return }
    if !askMenu(at: event.locationInWindow) { super.rightMouseDown(with: event) }
  }

  override func mouseDown(with event: NSEvent) {
    if isLocked { return }
    window?.makeFirstResponder(self)
    if event.modifierFlags.contains(.control), askMenu(at: event.locationInWindow) { return }
    switch hit(event.locationInWindow) {
    case .slanted(let column):
      pressTitle(column, event)
    case .returns(_, let column):
      menus.returns(column)
    case .heading(let column):
      open(heading(at: heads.convert(event.locationInWindow, from: nil), column: column))
    case .score(let row, let column) where row < shown.layout.rows:
      grade(Rules.Place(row: Double(row), column: Double(column)))
    case .score(_, let column):
      pressAverage(column)
    case .name(let row, true):
      pressName(row, event)
    case .name(let row, false):
      choose(Rules.Place(row: Double(row), column: Double(GridLayout.name)))
    default:
      super.mouseDown(with: event)
    }
  }

  // MARK: The keyboard

  override var acceptsFirstResponder: Bool { true }

  override func keyDown(with event: NSEvent) {
    // One pressed on a heading or an edge comes by here on its way to the window.
    guard (window?.firstResponder ?? self) === self, let key = GridKey(event) else { return super.keyDown(with: event) }
    if isBusy { waiting.append(key) } else { send(key) }
  }

  /// ⌘Z takes back the last change to this class's scores. In the box it is the box's own undo. Under the Grader it does
  /// nothing: AppKit asks this window too, once the sheet over it has no use for the key.
  @objc func undo(_ sender: Any?) { inLine(.undo) }

  /// ⌘⇧Z does again what the last ⌘Z took back. In the box it is the box's own redo.
  @objc func redo(_ sender: Any?) { inLine(.redo) }

  /// Redo is always on outside the box: the door does not say whether there is anything to do again.
  func validateUserInterfaceItem(_ item: NSValidatedUserInterfaceItem) -> Bool {
    let boxs = field?.text.currentEditor()?.undoManager
    let isUndo = [#selector(undo(_:)), #selector(redo(_:))].contains(item.action)
    if isUndo, model.grading != nil { return false }
    switch item.action {
    // While a key is being answered neither the box nor the scores are as it will leave them.
    case #selector(undo(_:)): return isBusy || (field == nil ? model.canUndo : boxs?.canUndo == true)
    case #selector(redo(_:)): return isBusy || field == nil || boxs?.canRedo == true
    default: return true
    }
  }

  override func becomeFirstResponder() -> Bool {
    needsDisplay = true
    hasKeyboard(true)
    return true
  }

  override func resignFirstResponder() -> Bool {
    hasKeyboard(false)
    return super.resignFirstResponder()
  }

  private func hasKeyboard(_ has: Bool) {
    var marked = marks
    marked.hasKeyboard = has
    mark(marked)
  }

  /// The grid has the keyboard when its page opens, as a table does on the Mac.
  override func viewDidMoveToWindow() {
    super.viewDidMoveToWindow()
    if let window, window.firstResponder === window { window.makeFirstResponder(self) }
  }
}

extension GridScroll {
  /// A cell was clicked, or a screen reader pressed it.
  func choose(_ place: Rules.Place) {
    if let cell = shown.chosen(at: place) { model.choose(cell) }
  }

  /// A score was clicked, or a screen reader pressed it: the Grader opens on it.
  func grade(_ place: Rules.Place) {
    choose(place)
    if case .score(let at)? = shown.chosen(at: place) { model.grade(at) }
  }

  /// The page answers in its own time. Once it has, the grid shows what changed and the next key has its turn.
  func answer() {
    model.inTurn(changes: false) { [weak self, model] in
      if let shown = model.shown { self?.show(shown, over: model.over) }
      self?.settle()
    }
  }

  /// Tab has gone past the end of a row: the keyboard goes on to the Class Averages, or back to the headings.
  func leave(back: Bool) {
    if back { heads.comeBack() } else { window?.makeFirstResponder(cells) }
  }

  /// Scrolls just far enough to bring a cell out from under the names, the headings and the edges.
  func reveal(_ place: Rules.Place) { reveal(row: Int(place.row), column: Int(place.column)) }

  /// With no row it is a heading, which only goes across.
  func reveal(row: Int?, column: Int) {
    let (layout, clip) = (shown.layout, contentView.bounds)
    var origin = clip.origin
    if layout.columns.indices.contains(column) {
      let box = cells.box(row ?? 0, column)
      if box.minX < clip.minX + layout.names {
        origin.x = box.minX - layout.names
      } else if box.maxX > clip.maxX {
        origin.x = box.maxX - clip.width
      }
    }
    if let row {
      let top = layout.head + CGFloat(row) * layout.row
      if top < clip.minY + layout.head {
        origin.y = top - layout.head
      } else if top + layout.row > clip.maxY {
        origin.y = top + layout.row - clip.height
      }
    }
    guard origin != clip.origin else { return }
    contentView.scroll(to: origin)
    reflectScrolledClipView(contentView)
  }
}

extension GridScroll {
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

  /// The page has less room, for Class Results or a smaller window. The average they are for, or else the chosen cell,
  /// stays on screen if it was.
  private func keepInView(from old: NSSize) {
    let (layout, sheet, clip) = (shown.layout, shown.sheet, contentView.bounds)
    guard clip.width < old.width || clip.height < old.height else { return }
    let open = layout.columns.firstIndex { sheet.pieces[$0.piece].assessment.id == marks.openOn }
    let average = open.map { Rules.Place(row: Double(layout.rows), column: Double($0)) }
    guard let place = average ?? marks.place else { return }
    let (row, column) = (Int(place.row), Int(place.column))
    let (box, was) = (cells.box(row, max(column, 0)), NSRect(origin: clip.origin, size: old))
    let isName = column < 0
    let isAcross = isName || (box.minX >= was.minX + layout.names && box.maxX <= was.maxX)
    guard isAcross, box.minY >= was.minY + layout.head, box.maxY <= was.maxY else { return }
    reveal(place)
  }

  override func hitTest(_ point: NSPoint) -> NSView? {
    let part = super.hitTest(point)
    return isLocked && part != nil ? self : part
  }

  func lockChanged() {
    guard let window else { return }
    if isLocked {
      guard let part = window.firstResponder as? NSView, part.isDescendant(of: self) else { return }
      window.makeFirstResponder(nil)
      hadKeyboard = part
    } else if let part = hadKeyboard {
      hadKeyboard = nil
      if window.firstResponder === window { window.makeFirstResponder(part.window == nil ? self : part) }
    }
  }
}
