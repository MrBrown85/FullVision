import AppKit
import Darwin
import PDFKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// By itself, in a run of its own: it ends a process that WebKit may share with another test's page.
@MainActor
struct PrintGradesLostProcessTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // The web view's own process ends while the box is open, as it does when the Mac is short of room: the pages still print.
  @Test(.timeLimit(.minutes(1))) func thePagesPrintAfterTheWebViewsProcessEnds() async throws {
    let opened = try await OpenedPrint.demo(mac)
    defer { opened.window.close() }
    let view = try #require(opened.model.paper).view
    try #require(view.responds(to: NSSelectorFromString("_webProcessIdentifier")))
    let process = try #require(view.value(forKey: "_webProcessIdentifier") as? Int32)
    try #require(process > 0 && kill(process, SIGKILL) == 0)
    try await until { view.value(forKey: "_webProcessIdentifier") as? Int32 != process }
    let file = PrintedFile()
    // Not waited for itself: a job that never answers would hold the run for good.
    var isSent: Bool?
    Task { isSent = await opened.model.print(opened.desk, in: file.panel) }
    try await until { isSent != nil }
    #expect(isSent == true)
    let printed = PDFDocument(url: file.url)
    #expect(printed?.pageCount == opened.model.box?.pages.count)
    #expect(printed?.string?.contains("Page 1 of 4") == true)
  }
}
