import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Grades drawn as words take their level's words, never its fill (docs/decisions/2026-12-23-darker-grade-words.md).
@MainActor
struct GradeColourTests {
  private nonisolated static let folder = ProcessInfo.processInfo.environment["FV_PICTURES"].map { URL(filePath: $0) }

  /// Every score of one student's is an Emerging, and one partner of a pair is graded apart.
  private static let anEmergingStudent = """
    (() => {
      const all = getScores('sci8');
      all.st3.forEach(e => (e.score = 1));
      saveScores('sci8', all);
      saveAssessments('sci8', getAssessments('sci8').map(a =>
        a.id === 'sci8a21' ? { ...a, gradedSeparately: ['st16'] } : a));
    })()
    """

  @Test(arguments: [NSAppearance.Name.aqua, .darkAqua])
  func gradesInTheGridAreTheirLevelsWords(_ look: NSAppearance.Name) async throws {
    let page = try await GridInWindow(try OneMac(), setUp: Self.anEmergingStudent)
    page.grid.appearance = NSAppearance(named: look)
    let (sheet, layout) = (page.sheet, page.page.shown.layout)
    var seen: Set<Double> = []
    for (index, row) in sheet.rows.enumerated() {
      guard let level = row.overall.grades.first?.level, level > 0, seen.insert(level).inserted else { continue }
      let grade = NSRect(x: layout.names - 60, y: CGFloat(index) * layout.row, width: 56, height: layout.row)
      try onlyWords(try Drawn(page.grid.people, grade), level)
    }
    #expect(seen.isSuperset(of: [1, 2, 3]))
    let averages = sheet.pieces.flatMap(\.columns).enumerated().prefix(6).filter { $0.element.averageLevel > 0 }
    #expect(averages.count > 1)
    for (index, column) in averages {
      try onlyWords(try Drawn(page.grid.cells, layout.cell(sheet.rows.count, index)), column.averageLevel)
    }
  }

  @Test func theListsBadgeIsItsLevelsWordsOnItsTint() throws {
    for level in [1.0, 2, 3, 4] {
      let badge = NSHostingView(rootView: LevelBadge(badge: Door.RosterBadge(text: "MMM", level: level, title: "")))
      badge.frame = NSRect(origin: .zero, size: badge.fittingSize)
      try onlyWords(try Drawn(badge, badge.bounds), level)
    }
  }

  private func onlyWords(_ drawn: Drawn, _ level: Double) throws {
    #expect(try drawn.count(Look.markWords(level)) > 5, "level \(level)")
    #expect(try drawn.count(Look.mark(level)) == 0, "level \(level)")
  }

  /// To lay before beside after: the whole Gradebook with its Class Average row, and the student list.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesThem(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    _ = try await desk.door.engine.call(Self.anEmergingStudent)
    let page = try await GradebookWindow(desk, height: 1300)
    defer { page.close() }
    let window = try #require(page.search?.window)
    window.appearance = NSAppearance(named: look)
    try await until { page.sheet?.rows.count == 27 }
    let name = look == .aqua ? "light" : "dark"
    try take(try #require(window.contentView), "gradebook-\(name)")
    let grid = try #require(page.grid)
    grid.reveal(Rules.Place(row: 0, column: Double(try #require(page.sheet).pieces.count - 1)))
    try take(try #require(window.contentView), "gradebook-end-\(name)")
    let list = try #require(window.contentView?.all(NSTableView.self).first)
    try take(list, "student-list-\(name)")
  }

  private func take(_ view: NSView, _ name: String) throws {
    view.window?.layoutIfNeeded()
    let screen = try #require(view.bitmapImageRepForCachingDisplay(in: view.visibleRect))
    view.effectiveAppearance.performAsCurrentDrawingAppearance {
      NSGraphicsContext.saveGraphicsState()
      NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: screen)
      Ink.fill(NSRect(origin: .zero, size: view.visibleRect.size), .windowBackgroundColor)
      NSGraphicsContext.restoreGraphicsState()
      view.cacheDisplay(in: view.visibleRect, to: screen)
    }
    let folder = try #require(Self.folder)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try #require(screen.representation(using: .png, properties: [:])).write(to: folder.appending(path: name + ".png"))
  }
}
