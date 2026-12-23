import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The Dashboard by day and by night, in a usual window and in the narrowest.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheDashboard(_ look: NSAppearance.Name) async throws {
    let mac = try OneMac()
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    for width in [1440, DeskWindow.narrowest] {
      let page = DashboardInWindow(desk, look: look, size: NSSize(width: width, height: 800))
      defer { page.close() }
      try await page.shows(try #require(try await page.rules().toGrade).spoken)
      try await Task.sleep(for: .milliseconds(500))
      try take(page.spoken.window, "dashboard-\(Int(width))-\(look == .aqua ? "light" : "dark")")
    }
  }

  /// What To Grade says when some or all of it didn't load, with the student list shut.
  @Test(.enabled(if: folder != nil), arguments: ["list_quiz", "list_course_submissions_since"])
  func takesTheWorkNotLoaded(_ read: String) async throws {
    let mac = try OneMac()
    var one = try OneClassChanged()
    try one.takeWork(mac)
    one.serve(mac)
    mac.server.refuse(read, 500, "{}")
    let desk = try await mac.signedIn()
    await desk.keepList(open: false)
    let page = DashboardInWindow(desk)
    defer { page.close() }
    try await page.shows(Rules.DashboardLabels.tryAgain)
    try await Task.sleep(for: .milliseconds(500))
    try take(page.spoken.window, "dashboard-\(read == "list_quiz" ? "partial" : "failed")")
  }

  /// A class with no students yet.
  @Test(.enabled(if: folder != nil)) func takesTheNewClass() async throws {
    let mac = try OneMac()
    var one = try OneClassChanged()
    for name in ["score_rows", "tag_rows", "students"] { one.book[name] = [Any]() }
    one.serve(mac)
    let page = DashboardInWindow(try await mac.signedIn())
    defer { page.close() }
    try await page.shows(Rules.DashboardLabels.noStudents)
    try await Task.sleep(for: .milliseconds(500))
    try take(page.spoken.window, "dashboard-new-class")
  }

  /// The student list's rows by themselves: in a picture of the whole window they are blank.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheStudentList(_ look: NSAppearance.Name) async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let page = DashboardInWindow(desk, look: look)
    defer { page.close() }
    try await until { page.spoken.window.contentView?.all(NSTableView.self).first?.numberOfRows ?? 0 >= 27 }
    try await Task.sleep(for: .milliseconds(500))
    let list = try #require(page.spoken.window.contentView?.all(NSTableView.self).first)
    let screen = try #require(list.bitmapImageRepForCachingDisplay(in: list.visibleRect))
    // What is behind the rows is not theirs to draw.
    list.effectiveAppearance.performAsCurrentDrawingAppearance {
      NSGraphicsContext.saveGraphicsState()
      NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: screen)
      Ink.fill(NSRect(origin: .zero, size: list.visibleRect.size), .windowBackgroundColor)
      NSGraphicsContext.restoreGraphicsState()
      list.cacheDisplay(in: list.visibleRect, to: screen)
    }
    let name = "student-list-\(look == .aqua ? "light" : "dark").png"
    try #require(screen.representation(using: .png, properties: [:])).write(
      to: try #require(Self.folder).appending(path: name))
  }
}
