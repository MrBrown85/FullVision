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
    page.grid.reveal(Rules.Place(row: Double(sheet.rows.count), column: 0))
    for (index, column) in averages {
      try onlyWords(try page.drawn(sheet.rows.count, index), column.averageLevel)
    }
    // The key's dashes are a draft's own.
    let key = NSHostingView(rootView: GradebookKey(entries: sheet.key.filter { $0.mark == .draft }).frame(width: 300))
    key.appearance = page.grid.appearance
    key.frame.size = key.fittingSize
    try onlyWords(try Drawn(key, key.bounds), 3)
  }

  @Test(arguments: [NSAppearance.Name.aqua, .darkAqua])
  func theListsBadgeIsItsLevelsWordsOnItsTint(_ look: NSAppearance.Name) throws {
    for level in [1.0, 2, 3, 4] {
      let badge = NSHostingView(rootView: LevelBadge(badge: Door.RosterBadge(text: "MMM", level: level, title: "")))
      badge.appearance = NSAppearance(named: look)
      badge.frame = NSRect(origin: .zero, size: badge.fittingSize)
      try onlyWords(try Drawn(badge, badge.bounds), level)
    }
  }

  private func onlyWords(_ drawn: Drawn, _ level: Double) throws {
    // In the dark a level's words and its fill are 23 apart, and the soft edge of a letter runs through the fill: only
    // what is very near either is counted.
    let words = try drawn.count(Look.markWords(level), within: 4)
    let fill = try drawn.count(Look.mark(level), within: 4)
    #expect(words > 5 && words > fill * 2, "level \(level): \(words) and \(fill)")
  }

  /// To lay before beside after: the whole Gradebook with its Class Average row, and the student list.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesThem(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    _ = try await desk.door.engine.call(Self.anEmergingStudent)
    let classId = try #require(desk.classId)
    let pair = try #require(try await desk.door.readAssessments(classId).first { $0.id.rawValue == "sci8a21" })
    // A draft at every level, Sam's own at the first.
    for (student, level) in [("st1", 2), ("st16", 3), ("st2", 4)] {
      let cell = Door.Cell(classId: classId, studentId: Door.StudentId(rawValue: student), assessmentId: pair.id)
      let level = Door.Level(level: level, plusMinus: 0)
      for row in pair.rows { #expect(try await desk.door.setLevel(cell, rowId: row.id, level: level).saved) }
    }
    let page = try await GradebookWindow(desk, height: 1500)
    defer { page.close() }
    let window = try #require(page.search?.window)
    window.appearance = NSAppearance(named: look)
    try await until { page.sheet?.rows.count == 27 }
    let name = look == .aqua ? "light" : "dark"
    try take(try #require(window.contentView), "gradebook-\(name)")
    let key = NSHostingView(rootView: GradebookKey(entries: try #require(page.sheet).key).frame(width: 1200))
    key.frame.size = key.fittingSize
    let keyWindow = NSWindow(contentRect: key.frame, styleMask: .borderless, backing: .buffered, defer: false)
    keyWindow.isReleasedWhenClosed = false
    keyWindow.appearance = window.appearance
    keyWindow.contentView = key
    try take(key, "key-\(name)")
    page.show(.competencies)
    try await until { page.grid?.shown.layout.isScores == false }
    // Along to the drafts.
    let grid = try #require(page.grid)
    let columns = grid.shown.sheet.pieces.flatMap { piece in piece.columns.map { _ in piece.assessment.id } }
    grid.reveal(Rules.Place(row: 0, column: Double(try #require(columns.lastIndex(of: pair.id)))))
    try take(try #require(window.contentView), "competencies-\(name)")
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
