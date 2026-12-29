import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Pictures of the Gradebook in a 1440 × 900 window, to lay beside the web's. They are made only when `FV_PICTURES`
/// names a folder to put them in.
@MainActor @Suite(.inTime)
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
    grid.choose(Rules.Place(row: 2, column: 5))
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

  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheFilters(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let page = try await GradebookWindow(desk, width: 1920, height: 900)
    defer { page.close() }
    let window = try #require(page.search?.window)
    window.appearance = NSAppearance(named: look)
    try await until { page.sheet?.shows.count == 4 }
    let panel = try await page.openFilter()
    panel.window.appearance = window.appearance
    try panel.pressChevron(5)
    for line in [1, 2, 3, 6, 7] { try await panel.press(line) }
    panel.list?.scrollRowToVisible(0)
    try await Task.sleep(for: .milliseconds(500))
    try take(panel.window, "filter-panel-\(look.rawValue)")
    try take(window, "filter-chips-\(look.rawValue)")
  }

  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheHeadings(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let page = try await GradebookWindow(desk, height: 900)
    defer { page.close() }
    let window = try #require(page.search?.window)
    window.appearance = NSAppearance(named: look)
    try await until { page.sheet?.rows.count == 27 }
    var grid = try #require(page.grid)
    window.makeFirstResponder(grid.heads)
    grid.heads.go(to: .title(2))
    try take(window, "titles-keyboard-\(look.rawValue)")
    for (edge, name) in zip(grid.edges, ["names", "titles"]) {
      window.makeFirstResponder(edge)
      try take(window, "edge-\(name)-\(look.rawValue)")
    }
    page.show(.competencies)
    try await until { page.grid?.shown.layout.isScores == false }
    grid = try #require(page.grid)
    window.makeFirstResponder(grid.heads)
    grid.heads.go(to: .title(1))
    try take(window, "headings-title-\(look.rawValue)")
    grid.heads.go(to: .code(3))
    try take(window, "headings-code-\(look.rawValue)")
    try take(try #require(window.childWindows?.first), "headings-tip-\(look.rawValue)")
  }

  func take(_ window: NSWindow, _ name: String) throws {
    try write(picture(of: window), name)
    try LookParts(window).write(to: try #require(Self.folder).appending(path: name + ".json"))
  }

  /// A menu or a question, where it is over the window it came from.
  func take(_ over: NSWindow, over window: NSWindow, _ name: String) throws {
    let screen = try picture(of: window)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: screen)
    let (at, size) = (over.frame.origin, try #require(over.contentView).bounds.size)
    let place = NSRect(
      x: at.x - window.frame.minX, y: at.y - window.frame.minY, width: size.width, height: size.height)
    try picture(of: over)
      .draw(in: place, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: false, hints: nil)
    NSGraphicsContext.restoreGraphicsState()
    try write(screen, name)
  }

  func write(_ screen: NSBitmapImageRep, _ name: String) throws {
    let folder = try #require(Self.folder)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try #require(screen.representation(using: .png, properties: [:])).write(to: folder.appending(path: name + ".png"))
  }

  /// What the screen shows. The view drawn by itself (`cacheDisplay`) has dark hints in its empty boxes, stray lines at
  /// the ends of its pills and no glass.
  private func picture(of window: NSWindow) throws -> NSBitmapImageRep {
    typealias Take = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
    let view = try #require(window.contentView)
    window.layoutIfNeeded()
    window.displayIfNeeded()
    CATransaction.flush()
    if PictureInTheDark.isDark { return try PictureInTheDark.take(window) }
    let take = try #require(dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage"))
    // This window alone, without its shadow.
    let whole = unsafeBitCast(take, to: Take.self)(.null, 1 << 3, UInt32(window.windowNumber), 1)?.takeRetainedValue()
    let image = try #require(whole)
    let (scale, box) = (CGFloat(image.width) / window.frame.width, view.convert(view.bounds, to: nil))
    let place = CGRect(
      x: box.minX * scale, y: (window.frame.height - box.maxY) * scale, width: box.width * scale,
      height: box.height * scale)
    let screen = NSBitmapImageRep(cgImage: try #require(image.cropping(to: place)))
    screen.size = view.bounds.size
    return screen
  }
}
