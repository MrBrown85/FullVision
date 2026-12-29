import AppKit
import SwiftUI
import Testing
import WebKit

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

extension SpokenWindow {
  /// Presses the first button whose name begins so.
  func open(_ start: String) throws { try press(try #require(words.first { $0.hasPrefix(start) })) }
}

/// Reporting's states as the web's boards have them (scripts/look/reporting.mjs). Only with FV_PICTURES.
extension GradebookPictures {
  @Test(.enabled(if: folder != nil)) func takesWriteCommentsStates() async throws {
    let page = PageInWindow(try await PageInWindow.demoDesk(try OneMac()), at: .page(.reporting))
    defer { page.close() }
    let window = page.spoken.window
    window.beKey()
    try await page.shows(Rules.ReportingLabels.teacherComment)
    try await Task.sleep(for: .seconds(2))
    try page.spoken.open("For the Class")
    try await Task.sleep(for: .seconds(1))
    // Tall enough to show it: nothing here scrolls to it.
    let usual = window.contentLayoutRect.size
    window.setContentSize(NSSize(width: usual.width, height: 1200))
    try await Task.sleep(for: .seconds(1))
    try take(window, "comments-class-light")
    window.setContentSize(usual)
    try page.spoken.open("For the Class")
    let words = try #require(window.contentView?.all(CommentTextView.self).first)
    window.makeFirstResponder(words)
    try await Task.sleep(for: .seconds(1))
    try take(window, "comments-editing-light")
    window.makeFirstResponder(nil)
    try await Task.sleep(for: .seconds(1))
    for _ in 0..<3 {
      try page.spoken.open("Approve and Next")
      try await Task.sleep(for: .milliseconds(1500))
    }
    try take(window, "comments-list-light")
  }

  @Test(.enabled(if: folder != nil)) func takesTheCommentGenerated() async throws {
    let page = PageInWindow(try await PageInWindow.demoDesk(try OneMac()), at: .page(.reporting))
    defer { page.close() }
    page.spoken.window.beKey()
    try await page.shows(Rules.ReportingLabels.teacherComment)
    // The second student, as the web's.
    try await until { page.desk.reportsKept.comments?.notes?.count == 27 }
    page.desk.commentOn = try await page.desk.door.readRosterRows(Door.ClassId(rawValue: "sci8"))[1].student.id
    try await Task.sleep(for: .seconds(2))
    try page.spoken.open("Generate")
    try await Task.sleep(for: .seconds(2))
    try take(page.spoken.window, "comments-generated-light")
  }

  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesPrintReports(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let name = look == .aqua ? "light" : "dark"
    desk.isPrintingReports = true
    let page = PageInWindow(desk, at: .page(.reporting), look: look)
    defer { page.close() }
    let window = page.spoken.window
    window.beKey()
    try await page.shows("double-sided")
    try await Task.sleep(for: .seconds(2))
    try await takeWithPages(window, "print-\(name)")
    let list = window.contentView?.all(NSTableView.self).first
    print("The list's chosen row on Print Reports:", list?.selectedRow ?? -2)
    guard look == .aqua else { return }
    let folds = desk.reportsKept
    folds.opened = [.assessments]
    try await Task.sleep(for: .seconds(1))
    try await takeWithPages(window, "print-choices-light")
    (folds.opened, folds.folded) = ([], [])
    try await Task.sleep(for: .seconds(1))
    scrollToEnd(of: window, inside: 272)
    try await Task.sleep(for: .milliseconds(500))
    try await takeWithPages(window, "print-panel-end-light")
    for _ in 0..<3 {
      try page.spoken.press(Labels.zoomOut)
      try await Task.sleep(for: .milliseconds(500))
    }
    try await takeWithPages(window, "print-zoomed-out-light")
  }

  /// The camera doesn't see what WebKit draws, so its own picture goes over it.
  private func takeWithPages(_ window: NSWindow, _ name: String) async throws {
    window.makeFirstResponder(nil)
    let pages = try #require(webView(in: window.contentView))
    // WebKit holds its motion still in a window nobody sees.
    _ = try? await pages.evaluateJavaScript("document.getAnimations().forEach(one => one.finish())")
    try await Task.sleep(for: .milliseconds(300))
    let cover = NSImageView(image: try await pages.takeSnapshot(configuration: nil))
    cover.frame = pages.convert(pages.bounds, to: window.contentView)
    window.contentView?.addSubview(cover)
    defer { cover.removeFromSuperview() }
    try take(window, name)
  }

  /// The page's part that is at least so wide, and beside the class list.
  func scrollToEnd(of window: NSWindow, inside width: CGFloat) {
    let parts = window.contentView?.all(NSScrollView.self) ?? []
    let part = parts.filter { $0.convert($0.bounds, to: nil).minX > 200 && $0.bounds.width >= width - 1 }
      .min { $0.convert($0.bounds, to: nil).minX < $1.convert($1.bounds, to: nil).minX }
    guard let part, let inside = part.documentView else { return }
    let end = inside.isFlipped ? max(0, inside.frame.height - part.contentView.bounds.height) : 0
    part.contentView.scroll(to: NSPoint(x: 0, y: end))
    part.reflectScrolledClipView(part.contentView)
  }
}
