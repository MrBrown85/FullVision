import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A card's bar of levels by itself, at widths the Grader's window doesn't reach with four levels.
extension GraderTests {
  @Test("L31: the chosen level's name turns short by itself, the others only together, and picking one moves none")
  func shortensLevelNames() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    var stood: [CGFloat: [NSRect]] = [:]
    for key in try #require(grader.shown.cards.first).levels.filter({ !$0.isChosen }).prefix(2).map(\.key) {
      let card = try await pick(key, in: grader)
      let others = card.levels.filter { !$0.isChosen }
      // Developing is the widest: 326 points hold any other name in a column. 440 hold it too, but none beside − and +.
      let areTight = others.contains { $0.level == 2 }
      for width in [CGFloat(326), 440, 900] {
        let bar = try await BarInWindow([card], grader, width)
        defer { bar.window.close() }
        let names = try bar.names()
        let isShort = width == 326 && areTight
        #expect(others.allSatisfy { names[$0.key] == (isShort ? $0.short : $0.name) }, "\(width) \(names)")
        // Below 426 points not even its short name has room, and the Grader is never so narrow.
        let chosen = try #require(card.levels.first { $0.isChosen })
        #expect(width == 326 || names[chosen.key] == (width == 440 ? chosen.short : chosen.name), "\(width) \(names)")
        #expect(bar.columns.allSatisfy { abs($0.width - bar.columns[0].width) < 0.5 }, "\(width)")
        #expect(stood[width] ?? bar.columns == bar.columns, "\(width)")
        stood[width] = bar.columns
      }
    }
  }

  @Test("L31: a rubric's own levels turn to their numbers all together")
  func shortensNumberedLevels() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.sixLevels)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = try await pick(5, in: grader)
    // As narrow as the Grader ever is, where only the longest names don't fit, and wide.
    for (width, isShort) in [(CGFloat(672), true), (1100, false)] {
      let bar = try await BarInWindow([card], grader, width)
      defer { bar.window.close() }
      let names = try bar.names()
      #expect(card.levels.allSatisfy { names[$0.key] == (isShort ? $0.number : "\($0.number) \($0.name)") }, "\(names)")
    }
  }

  @Test("J38: the level given the first time, and no other, is outlined")
  func outlinesTheFirstLevel() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    var card = try await pick(3, in: grader)
    for outlined in [nil, 2.0] {
      card.was = Rules.CardWas(words: "", isToPick: false, outlined: outlined)
      let bar = try await BarInWindow([card], grader, 900)
      defer { bar.window.close() }
      let view = try #require(bar.window.contentView)
      let whole = try zip(card.levels, bar.columns).filter { level, column in
        try !level.isChosen && Drawn(view, column).inkWidth > column.width - 6
      }
      #expect(whole.map(\.0.key) == [outlined].compactMap(\.self))
    }
  }

  /// Chooses a level of the first card, unless it is chosen already.
  private func pick(_ key: Double, in grader: Grader) async throws -> Rules.GraderCard {
    let isChosen = { grader.shown.cards[0].levels.contains { $0.isChosen && $0.key == key } }
    if !isChosen() { grader.pick(key, on: grader.shown.cards[0].rowId, for: grader.shown.cell) }
    try await until { isChosen() }
    return grader.shown.cards[0]
  }
}

/// The bars of these cards, one under another, and nothing else.
@MainActor
struct BarInWindow {
  let window: NSWindow
  private let card: Rules.GraderCard
  /// Where each level of the first is, in the window's own points from its top left.
  let columns: [NSRect]

  init(_ cards: [Rules.GraderCard], _ grader: Grader, _ width: CGFloat) async throws {
    let window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: width, height: CGFloat(cards.count * 50 - 12)), styleMask: .borderless,
      backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: .aqua)
    window.contentView = NSHostingView(
      rootView: VStack(spacing: 12) {
        ForEach(cards, id: \.rowId) { LevelPicker(card: $0, cell: grader.shown.cell, grader: grader) }
      }.frame(width: width).background(Look.surface))
    window.orderBack(nil)
    let (card, spoken) = (try #require(cards.first), SpokenWindow(reading: window))
    try await until { card.levels.allSatisfy { spoken.places[$0.spoken]?.isEmpty == false } }
    let places = spoken.places
    columns = card.levels.compactMap { places[$0.spoken] }.map {
      NSRect(x: $0.minX - window.frame.minX, y: window.frame.maxY - $0.maxY, width: $0.width, height: $0.height)
    }
    (self.window, self.card) = (window, card)
  }

  /// The name each level has on screen, by its key: the one of its two that is as wide as what is drawn.
  func names() throws -> [Double: String] {
    let view = try #require(window.contentView)
    let names = try zip(card.levels, columns).map { level, column in
      var room = column
      if level.isChosen, card.signs != nil { room.size.width -= 64 }
      let drawn = try Drawn(view, room).inkWidth
      let font = NSFont.systemFont(ofSize: Look.textBase, weight: level.isChosen ? .bold : .medium)
      func off(_ name: String) -> CGFloat { abs(name.size(withAttributes: [.font: font]).width - drawn) }
      let whole = level.number.isEmpty ? level.name : "\(level.number) \(level.name)"
      let short = level.short.isEmpty ? level.number : level.short
      return (level.key, off(short) < off(whole) ? short : whole)
    }
    return Dictionary(uniqueKeysWithValues: names)
  }
}
