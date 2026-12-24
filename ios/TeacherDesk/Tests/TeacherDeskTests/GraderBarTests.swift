import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A card's bar of levels by itself, at widths the Grader's window doesn't reach with four levels.
extension GraderTests {
  @Test("A level's name is short only where it doesn't fit in its own column, and picking a level moves none of them")
  func shortensOnlyWhatDoesNotFit() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    var stood: [CGFloat: [NSRect]] = [:]
    for key in try #require(grader.shown.cards.first).levels.filter({ !$0.isChosen }).prefix(2).map(\.key) {
      grader.pick(key, on: grader.shown.cards[0].rowId, for: grader.shown.cell)
      try await until { grader.shown.cards[0].levels.contains { $0.isChosen && $0.key == key } }
      let card = grader.shown.cards[0]
      // In 440 points a column has room for any of the names, but not for one with − and + after it.
      for (width, isNarrow) in [(CGFloat(440), true), (900, false)] {
        let bar = try await BarInWindow(card, grader, width)
        defer { bar.window.close() }
        #expect(try bar.names() == card.levels.map { isNarrow && $0.isChosen ? $0.short : $0.name }, "\(width)")
        #expect(bar.columns.allSatisfy { abs($0.width - bar.columns[0].width) < 0.5 }, "\(width)")
        #expect(stood[width] ?? bar.columns == bar.columns, "\(width)")
        stood[width] = bar.columns
      }
    }
  }
}

@MainActor
struct BarInWindow {
  let window: NSWindow
  let card: Rules.GraderCard
  /// Where each level is, in the window's own points from its top left.
  private(set) var columns: [NSRect] = []

  init(_ card: Rules.GraderCard, _ grader: Grader, _ width: CGFloat) async throws {
    let size = NSSize(width: width, height: 38)
    window = NSWindow(
      contentRect: NSRect(origin: .zero, size: size), styleMask: .borderless, backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: .aqua)
    window.contentView = NSHostingView(rootView: LevelPicker(card: card, grader: grader).frame(width: width))
    window.orderBack(nil)
    self.card = card
    let spoken = SpokenWindow(reading: window)
    try await until { card.levels.allSatisfy { spoken.places[$0.spoken]?.isEmpty == false } }
    let places = spoken.places
    columns = card.levels.compactMap { places[$0.spoken] }.map {
      NSRect(x: $0.minX - window.frame.minX, y: window.frame.maxY - $0.maxY, width: $0.width, height: $0.height)
    }
  }

  /// The name each level has on screen: the one of its two that is as wide as what is drawn.
  func names() throws -> [String] {
    let view = try #require(window.contentView)
    return try zip(card.levels, columns).map { level, column in
      var room = column
      if level.isChosen { room.size.width -= 64 }
      let drawn = try Drawn(view, room).inkWidth
      let font = NSFont.systemFont(ofSize: Look.textBase, weight: level.isChosen ? .bold : .medium)
      return [level.name, level.short].min { one, other in
        abs(one.size(withAttributes: [.font: font]).width - drawn)
          < abs(other.size(withAttributes: [.font: font]).width - drawn)
      } ?? ""
    }
  }
}
