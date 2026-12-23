import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Pictures of the Gradebook in a 1440 × 900 window, to lay beside the web's. They are made only when `FV_PICTURES`
/// names a folder to put them in.
@MainActor
struct GradebookPictures {
  nonisolated static let folder = ProcessInfo.processInfo.environment["FV_PICTURES"].map { URL(filePath: $0) }

  @Test(.enabled(if: folder != nil)) func takesThem() async throws {
    let desk = try OneMac().desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let page = try await GradebookWindow(desk, height: 900)
    defer { page.close() }
    let window = try #require(page.search?.window)
    window.appearance = NSAppearance(named: .aqua)
    try await until { page.sheet?.rows.count == 27 }
    let grid = try #require(page.grid)
    window.makeFirstResponder(nil)
    try take(window, "scores")
    let box = grid.cells.box(2, 5)
    grid.hover(grid.cells.convert(NSPoint(x: box.midX, y: box.midY), to: nil))
    try take(window, "scores-pointer")
    grid.hover(nil)
    window.makeFirstResponder(grid)
    grid.onChoose(Rules.Place(row: 2, column: 5))
    try await until { grid.marks.place != nil }
    try take(window, "scores-keyboard")
    window.makeFirstResponder(nil)
    grid.reveal(Rules.Place(row: 27, column: 5))
    try take(window, "scores-average")
    grid.reveal(Rules.Place(row: 0, column: 0))
    page.show(.competencies)
    try await until { page.sheet?.pieces.contains { $0.columns.count > 1 } == true }
    try await until { page.grid?.shown.layout.isScores == false }
    try take(window, "competencies")
  }

  private func take(_ window: NSWindow, _ name: String) throws {
    let (view, folder) = (try #require(window.contentView), try #require(Self.folder))
    window.layoutIfNeeded()
    let screen = try #require(view.bitmapImageRepForCachingDisplay(in: view.bounds))
    view.cacheDisplay(in: view.bounds, to: screen)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try #require(screen.representation(using: .png, properties: [:])).write(to: folder.appending(path: name + ".png"))
  }
}
