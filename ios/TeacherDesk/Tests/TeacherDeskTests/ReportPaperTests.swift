import AppKit
import Foundation
import PDFKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The report sheets of the made-up class of 27, filled and printed to a file by the Mac. e2e/new-report-paper.spec.js
/// does the same in Chrome, and both are held to one list of what goes on which side.
@MainActor
struct ReportPaperTests {
  struct Given: Decodable {
    let reports: [Rules.PaperReport]
    /// By typeface and paper, then by student: "0 1 2[0-20] / 2[20-31] 3".
    let sides: [String: [String: String]]
  }
  struct Case: Sendable {
    let face: String
    let size: Rules.PaperSize
  }
  typealias Sides = [[[Rules.PaperPiece]]]

  let mac: OneMac
  let given: Given
  init() throws {
    mac = try OneMac()
    given = try JSONDecoder().decode(
      Given.self, from: Data(contentsOf: OneMac.pack.appending(path: "report-class.json")))
  }

  private func open(face: String) async throws -> (Rules, ReportPaper) {
    let desk = try mac.desk()
    await desk.open()
    let paper = try #require(await ReportPaper.open(desk.resources))
    try await style("article { font-family: '\(face)' !important; }", on: paper)
    return (desk.door.rules, paper)
  }

  private func style(_ css: String, on paper: ReportPaper) async throws {
    _ = try await paper.paper.view.callAsyncJavaScript(
      "document.head.appendChild(document.createElement('style')).textContent = css; document.body.offsetHeight",
      arguments: ["css": css], contentWorld: .defaultClient)
  }

  /// Prints over a window of the teacher's, not the hidden one, and says what is wrong with the PDF.
  private func faults(_ paper: ReportPaper, _ sides: Sides, _ size: Rules.PaperSize) async throws -> [String] {
    let teachers = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 400, height: 400), styleMask: .titled, backing: .buffered, defer: false
    )
    teachers.isReleasedWhenClosed = false
    teachers.orderBack(nil)
    defer { teachers.close() }
    let file = PrintedFile()
    #expect(await paper.print(on: size, named: "Reports", in: file.panel, over: teachers))
    let printed = try #require(PDFDocument(url: file.url))
    defer { try? FileManager.default.removeItem(at: file.url) }
    let due = zip(given.reports, sides).flatMap { report, sides in
      sides.enumerated().map { (report: report, pieces: $1, side: $0) }
    }
    guard printed.pageCount == due.count else { return ["\(printed.pageCount) pages, not \(due.count)"] }
    var all: [String] = []
    for (at, side) in due.enumerated() {
      let page = try #require(printed.page(at: at))
      var found = faults(on: page, side.report, side.pieces, size)
      let isWhole = sorted(page.string ?? "") == sorted(words(side.report, side.pieces, side.side))
      if !isWhole { found.append("other words") }
      all += found.map { "\(side.report.name), side \(side.side + 1): \($0)" }
    }
    return all
  }

  private func faults(
    on page: PDFPage, _ report: Rules.PaperReport, _ pieces: [Rules.PaperPiece], _ size: Rules.PaperSize
  ) -> [String] {
    var faults: [String] = []
    let box = page.bounds(for: .mediaBox)
    if box.size != NSSize(width: 612, height: size == .legal ? 1008 : 792) { faults.append("paper \(box.size)") }
    // The margins: 1/2 inch at the sides, 3/8 at the foot, 1/4 at the top.
    let inside = NSRect(x: 35.5, y: 26.5, width: 541, height: box.height - 44)
    if let words = page.selection(for: box), !inside.contains(words.bounds(for: page)) {
      faults.append("words in the margin, \(words.bounds(for: page))")
    }
    let hasHeading = pieces.contains { piece in
      report.blocks[Int(piece.block)].rows.dropFirst(Int(piece.from)).prefix(Int(piece.to - piece.from))
        .contains(where: \.isHeading)
    }
    if hasHeading, !hasShading(page) { faults.append("no shading") }
    return faults
  }

  /// A grey bar across the page, looked for down a line just inside the right margin.
  private func hasShading(_ page: PDFPage) -> Bool {
    let size = page.bounds(for: .mediaBox).size
    guard let picture = page.thumbnail(of: size, for: .mediaBox).tiffRepresentation.flatMap(NSBitmapImageRep.init)
    else { return false }
    let x = Int(Double(picture.pixelsWide) * 570 / 612)
    let greys = (0..<picture.pixelsHigh).filter {
      let white = picture.colorAt(x: x, y: $0)?.usingColorSpace(.deviceGray)?.whiteComponent ?? 1
      return white > 0.7 && white < 0.95
    }
    return greys.count > 8
  }

  private func words(_ report: Rules.PaperReport, _ pieces: [Rules.PaperPiece], _ side: Int) -> String {
    let said = pieces.flatMap { piece in
      let block = report.blocks[Int(piece.block)]
      let rows = block.rows.isEmpty ? [] : block.rows[Int(piece.from)..<Int(piece.to)]
      return [block.title, piece.from > 0 ? "(continued)" : "", block.text] + block.heads + rows.flatMap(\.cells)
    }
    return (side > 0 && !pieces.isEmpty ? "\(report.name) (continued)" : "") + said.joined()
  }

  /// Every letter, in order of the alphabet: PDFKit reads a table's cells in an order of its own.
  private func sorted(_ words: String) -> [Character] {
    words.precomposedStringWithCompatibilityMapping.filter { !$0.isWhitespace }.sorted()
  }

  private func inShort(_ report: Rules.PaperReport, _ sides: [[Rules.PaperPiece]]) -> String {
    sides.map { side in
      side.map {
        let rows = report.blocks[Int($0.block)].rows.isEmpty ? "" : "[\(Int($0.from))-\(Int($0.to))]"
        return "\(Int($0.block))\(rows)"
      }.joined(separator: " ")
    }.joined(separator: " / ")
  }
}

extension ReportPaperTests {
  // AB1 AB2 AB5 AB10 AB15 AB16
  @Test(arguments: [
    Case(face: "Helvetica Neue", size: .letter), Case(face: "Helvetica Neue", size: .legal),
    Case(face: "Arial", size: .letter), Case(face: "Arial", size: .legal),
  ])
  func fillsAndPrintsAsTheWebDoes(_ one: Case) async throws {
    let (rules, paper) = try await open(face: one.face)
    defer { paper.close() }
    let sides = try await paper.fill(given.reports, on: one.size, rules)
    let web = try #require(given.sides["\(one.face), \(one.size.rawValue)"])
    try #require(sides.count == 27)
    for (report, sides) in zip(given.reports, sides) {
      #expect(inShort(report, sides) == web[report.name], "\(report.name)")
      #expect(sides.count.isMultiple(of: 2))
    }
    #expect(try await faults(paper, sides, one.size) == [])
  }

  // A side a hair too tall, shading left to the Mac and a block left out are each caught.
  @Test func catchesAPlantedFault() async throws {
    let (rules, paper) = try await open(face: "Arial")
    defer { paper.close() }
    let sides = try await paper.fill(given.reports, on: .letter, rules)
    try await style("article { height: calc(11in + 1px) !important; }", on: paper)
    let tooTall = try await faults(paper, sides, .letter)
    #expect(tooTall.count == 1 && tooTall[0].hasSuffix("pages, not \(sides.joined().count)"))
    try await style("article { height: calc(11in - 2px) !important; }", on: paper)
    try await style("article { print-color-adjust: economy !important; }", on: paper)
    #expect(try await faults(paper, sides, .letter).contains("Ada Fenwick, side 1: no shading"))
    try await style("article { print-color-adjust: exact !important; }", on: paper)
    _ = try await paper.paper.view.callAsyncJavaScript(
      "document.querySelector('[data-block]:nth-child(2)').remove()", contentWorld: .defaultClient)
    #expect(try await faults(paper, sides, .letter) == ["Ada Fenwick, side 1: other words"])
  }
}
