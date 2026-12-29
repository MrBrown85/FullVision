import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The bars of these cards, one under another, and nothing else.
@MainActor
struct BarInWindow {
  let window: NSWindow

  init(_ cards: [Rules.GraderCard], _ grader: Grader, _ width: CGFloat) async throws {
    let window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: width, height: CGFloat(cards.count * 50 - 12)), styleMask: .borderless,
      backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: .aqua)
    window.contentView = NSHostingView(
      rootView: VStack(spacing: 12) {
        ForEach(cards, id: \.rowId) { LevelPicker(card: $0, cell: grader.shown.cell, grader: grader, across: width) }
      }.frame(width: width).background(Look.surface))
    window.orderBack(nil)
    let (card, spoken) = (try #require(cards.first), SpokenWindow(reading: window))
    try await until { card.levels.allSatisfy { spoken.places[$0.spoken]?.isEmpty == false } }
    self.window = window
  }
}
