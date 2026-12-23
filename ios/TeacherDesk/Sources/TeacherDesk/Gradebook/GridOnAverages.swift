import AppKit
import TeacherKit

/// When the card on a Class Average shows: at once under the pointer, or on the one a key goes to. A press, Escape, a
/// scroll or the pointer leaving puts it away (web/useAverageCard.ts).
@MainActor
final class AverageCards {
  weak var grid: GridScroll?
  /// What the card under a column says. Nil on a reading benchmark, and where the results are open.
  var card: (Int) async -> Rules.AverageCardShown? = { _ in nil }
  private(set) var shown: Rules.AverageCardShown?
  private var resting: Int?
  private var waiting: Task<Void, Never>?
  private let panel = CardPanel()

  /// The pointer is on the average under a column, or on none.
  func rest(on column: Int?) {
    guard column != resting else { return }
    show(column)
  }

  func show(_ column: Int?) {
    close()
    resting = column
    guard let column else { return }
    waiting = Task { [weak self] in
      guard let card = await self?.card(column), !Task.isCancelled else { return }
      self?.put(card, column)
    }
  }

  private func put(_ card: Rules.AverageCardShown, _ column: Int) {
    guard let grid, let window = grid.window else { return }
    shown = card
    let box = grid.cells.box(grid.shown.layout.rows, column)
    let cell = window.convertToScreen(grid.cells.convert(box, to: nil))
    panel.show(AverageCard(card: card), within: AverageCard.width, over: window) { size in
      CardPanel.centred(size, over: cell, in: window.frame)
    }
  }

  /// Puts it away. The pointer has to leave the average before it opens there again.
  func close() {
    waiting?.cancel()
    shown = nil
    panel.hide()
  }
}

/// The Class Averages by keyboard. They are one Tab stop, after the scores: ← → Home and End go along them. Return or
/// Space does what a click does.
extension CellsPart {
  private var grid: GridScroll? { enclosingScrollView as? GridScroll }

  override var acceptsFirstResponder: Bool { !shown.layout.columns.isEmpty && !NSApp.isClicking }
  /// To the Mac the headings are the grid's one stop (GridOnHeadings.swift).
  override var canBecomeKeyView: Bool { false }

  /// The average the keyboard is on, or comes back to.
  var stop: Int { min(last, shown.layout.columns.count - 1) }

  func go(to column: Int) {
    last = column
    grid?.reveal(row: nil, column: column)
    grid?.averages.show(column)
    grid?.markAverage(column)
    NSAccessibility.post(element: self, notification: .selectedCellsChanged)
  }

  override func keyDown(with event: NSEvent) {
    guard let grid, event.modifierFlags.isDisjoint(with: [.command, .control, .option]) else {
      return super.keyDown(with: event)
    }
    if let way = HeadsPart.ways[event.keyCode] { return grid.onHeadingKey(way) }
    switch GridKey(event) {
    case GridKey(name: "Enter"), GridKey(name: " "): grid.pressAverage(stop)
    case GridKey(name: "Escape") where grid.averages.shown != nil: grid.averages.close()
    case GridKey(name: "Escape"): grid.escape(from: self)
    case GridKey(name: "Tab"): window?.selectKeyView(following: grid.heads)
    case GridKey(name: "Tab", shift: true): window?.makeFirstResponder(grid)
    default: super.keyDown(with: event)
    }
  }

  override func becomeFirstResponder() -> Bool {
    if NSApp.isClicking { grid?.markAverage(stop) } else { go(to: stop) }
    return true
  }

  override func resignFirstResponder() -> Bool {
    grid?.averages.close()
    grid?.markAverage(nil)
    return super.resignFirstResponder()
  }
}

extension GridScroll {
  /// A click on the average under a column, or Return: its Class Results open, or close again.
  func pressAverage(_ column: Int) {
    cells.last = column
    window?.makeFirstResponder(cells)
    averages.close()
    opener = cells
    onAverage(column)
  }

  func markAverage(_ column: Int?) {
    var marked = marks
    marked.average = column
    mark(marked)
  }

  /// Escape on what opened Class Results closes them.
  func escape(from part: NSResponder) {
    if opener === part { onEscape() }
  }
}
