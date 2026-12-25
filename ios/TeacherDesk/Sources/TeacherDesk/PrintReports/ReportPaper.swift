import AppKit
import TeacherKit
import WebKit

/// A class's report sheets, measured and printed by the web's own page (features/print-reports/web/) in a web view no one
/// sees. It is in a window off the screen: WebKit prints nothing from a view in no window.
@MainActor
final class ReportPaper {
  private let paper: SheetPaper
  private let window: NSWindow
  /// The web's measuring, run beside the page and never in it.
  let script: String

  static func open(_ resources: Bundle) async -> ReportPaper? {
    guard let script = resources.url(forResource: "report-page", withExtension: "js"),
      let text = try? String(contentsOf: script, encoding: .utf8),
      let paper = await SheetPaper.open(resources, page: "report-page")
    else { return nil }
    return ReportPaper(paper, script: text)
  }

  private init(_ paper: SheetPaper, script: String) {
    (self.paper, self.script) = (paper, script)
    window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 816, height: 1056), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = paper.view
    window.orderBack(nil)
  }

  func close() { window.close() }

  /// What a page is drawn in, for a sheet of another kind to measure and print.
  var printed: WKWebView? { paper.view }

  /// Fills each report's sides, and leaves the sheets on the page. Answers which rows of which block went on each side.
  func fill(_ reports: [Rules.PaperReport], on size: Rules.PaperSize, _ rules: Rules) async throws
    -> [[[Rules.PaperPiece]]]
  {
    try await run("document.body.innerHTML = html", ["html": rules.reportsToMeasure(reports)])
    let answer = try await run(
      "\(script)\nreturn JSON.stringify(readSides(document, size))", ["size": size.rawValue])
    let sides = try JSONDecoder().decode([[[Rules.PaperPiece]]].self, from: Data((answer as? String ?? "").utf8))
    try await run("document.body.innerHTML = html", ["html": rules.reportSheets(reports, sides: sides, size: size)])
    return sides
  }

  /// Prints every side through the Mac's print window, over the teacher's own.
  func print(on size: Rules.PaperSize, named name: String, in panel: PrintPanel, over window: NSWindow) async -> Bool {
    let paperSize = NSSize(width: 612, height: size == .legal ? 1008 : 792)
    return await paper.print(on: paperSize, margin: 0, named: name, in: panel, over: window)
  }

  /// Runs a script beside the page.
  @discardableResult
  func run(_ script: String, _ arguments: [String: Any] = [:]) async throws -> Any? {
    try await paper.view.callAsyncJavaScript(script, arguments: arguments, contentWorld: .defaultClient)
  }
}
