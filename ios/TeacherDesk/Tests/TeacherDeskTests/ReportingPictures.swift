import AppKit
import SwiftUI
import Testing
import WebKit

@testable import TeacherDesk
@testable import TeacherKit

/// Pictures of Reporting, to look at. Only with FV_PICTURES.
extension GradebookPictures {
  private func comments(_ look: NSAppearance.Name, width: CGFloat = 1440) async throws -> (PageInWindow, OneMac) {
    let mac = try OneMac()
    let desk = try await PageInWindow.demoDesk(mac)
    return (PageInWindow(desk, at: .page(.reporting), look: look, size: NSSize(width: width, height: 1000)), mac)
  }

  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesWriteComments(_ look: NSAppearance.Name) async throws {
    let (page, _) = try await comments(look)
    defer { page.close() }
    let name = look == .aqua ? "light" : "dark"
    try await page.shows(Rules.ReportingLabels.generate)
    try await Task.sleep(for: .seconds(2))
    try take(page.spoken.window, "comments-\(name)")
    for box in ["Grade", "Best Piece", "Strength", "Observations", "Next Step", "For the Class"] {
      if let title = page.spoken.words.first(where: { $0.hasPrefix(box) }) { try? page.spoken.press(title) }
    }
    try await Task.sleep(for: .seconds(2))
    try take(page.spoken.window, "comments-open-\(name)")
  }

  @Test(.enabled(if: folder != nil)) func takesWriteCommentsNarrow() async throws {
    let (page, _) = try await comments(.aqua, width: 1000)
    defer { page.close() }
    try await page.shows(Rules.ReportingLabels.generate)
    try await Task.sleep(for: .seconds(2))
    try take(page.spoken.window, "comments-narrow")
  }

  @Test(.enabled(if: folder != nil)) func takesTheCommentSheets() async throws {
    let mac = try OneMac()
    let desk = try await PageInWindow.demoDesk(mac)
    let model = WriteCommentsModel(desk, Door.ClassId(rawValue: "sci8"))
    await model.load()
    try await model.read(model.asked)
    let place = try #require(model.place)
    let bank = PageInWindow(
      desk, showing: BankSheet(model: model, place: place, part: .strengths, gap: 1),
      size: NSSize(width: 820, height: 760))
    try await Task.sleep(for: .seconds(3))
    try take(bank.spoken.window, "comments-bank")
    bank.close()
    let sources = PageInWindow(
      desk, showing: SourcesSheet(model: model, place: place), size: NSSize(width: 720, height: 600))
    try await Task.sleep(for: .seconds(1))
    try take(sources.spoken.window, "comments-sources")
    sources.close()
  }

  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesPrintReports(_ look: NSAppearance.Name) async throws {
    let mac = try OneMac()
    let desk = try await PageInWindow.demoDesk(mac)
    let sci8 = Door.ClassId(rawValue: "sci8")
    let (reports, report) = (try await desk.door.readReports(sci8), try await desk.door.readReportShown(sci8))
    let name = look == .aqua ? "light" : "dark"
    let page = PageInWindow(
      desk, showing: PrintTab(desk: desk, classId: sci8, reports: reports, report: report) { _ in }, look: look,
      size: NSSize(width: 1200, height: 900))
    defer { page.close() }
    try await page.shows("double-sided")
    try take(page.spoken.window, "print-\(name)")
    let web = try #require(webView(in: page.spoken.window.contentView))
    let pages = try await web.takeSnapshot(configuration: nil)
    let data = try #require(pages.tiffRepresentation.flatMap(NSBitmapImageRep.init(data:)))
    try write(data, "print-pages-\(name)")
    try page.spoken.press(Rules.PrintReportsLabels.printReports)
    try await Task.sleep(for: .seconds(4))
    if let box = page.spoken.window.attachedSheet { try take(box, "print-box-\(name)") }
  }

  private func webView(in view: NSView?) -> WKWebView? {
    guard let view else { return nil }
    return view as? WKWebView ?? view.subviews.lazy.compactMap { webView(in: $0) }.first
  }
}
