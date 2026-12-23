#if os(macOS)
import AppKit
import TeacherKit

/// The Class Averages by keyboard. They are one Tab stop, after the scores: ← → Home and End go along them. Return or
/// Space does what a click does.
extension CellsPart {
  override var acceptsFirstResponder: Bool { !shown.layout.columns.isEmpty && !NSApp.isClicking }
  /// To the Mac the headings are the grid's one stop (GridOnHeadings.swift).
  override var canBecomeKeyView: Bool { false }

  /// The average the keyboard is on, or comes back to.
  var stop: Int { min(last, shown.layout.columns.count - 1) }

  func go(to column: Int) {
    last = column
    grid?.reveal(row: nil, column: column)
    // As if the pointer were on it: moving the pointer puts this one away too.
    grid?.averages.rest(on: nil)
    grid?.averages.rest(on: column)
    grid?.markAverage(column)
    NSAccessibility.post(element: self, notification: .selectedCellsChanged)
  }

  override func keyDown(with event: NSEvent) {
    guard let grid, event.modifierFlags.isDisjoint(with: [.command, .control, .option]) else {
      return super.keyDown(with: event)
    }
    if let way = HeadsPart.ways[event.keyCode] { return grid.goAlong(way) }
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
  /// The card on a Class Average, at once: under the pointer, or on the one a key goes to (web/useAverageCard.ts). There is
  /// none on a reading benchmark, or where the results are open.
  func averageCards() -> HoverCard<Int, Rules.AverageCardShown> {
    HoverCard(after: .zero, says: model.averageCard) { [weak self] column, card, panel in
      guard let self, let window else { return }
      let cell = cells.onScreen(cells.box(shown.layout.rows, column))
      panel.show(AverageCard(card: card), within: AverageCard.width, over: window) {
        CardPanel.centred($0, over: cell, in: window.frame)
      }
    }
  }

  /// A click on the average under a column, or Return: its Class Results open, or close again.
  func pressAverage(_ column: Int) {
    cells.last = column
    window?.makeFirstResponder(cells)
    averages.close()
    opener = cells
    model.pressAverage(column)
  }

  func markAverage(_ column: Int?) {
    var marked = marks
    marked.average = column
    mark(marked)
  }

  /// Escape on what opened Class Results closes them.
  func escape(from part: NSResponder) {
    if opener === part { model.results.close() }
  }
}
#endif
