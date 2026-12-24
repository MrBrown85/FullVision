import AppKit
import Foundation
import PDFKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The report sheets of the made-up class of 27, filled and printed to a file by the Mac. e2e/new-report-paper.spec.js
/// does the same in Chrome, and both are held to one list of how tall each part is and what goes on which side.
@MainActor
struct ReportPaperTests {
  struct Given: Decodable {
    let reports: [Rules.PaperReport]
    /// By typeface and paper, then by student: "0 1 2[0-20] / 2[20-31] 3".
    let sides: [String: [String: String]]
    /// By typeface, then by student: the line that names them, then what is around each block's rows, and each row.
    let talls: [String: [String: [[Double]]]]
  }
  /// What the page measured (features/print-reports/model/sides.ts, `DrawnReport`).
  struct Drawn: Decodable {
    struct Row: Decodable { let tall: Double }
    struct Block: Decodable {
      let around: Double
      let rows: [Row]
    }
    let line: Double
    let blocks: [Block]
    var talls: [[Double]] { [[line]] + blocks.map { [$0.around] + $0.rows.map(\.tall) } }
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
    // Helvetica Neue is the sheets' own, so nothing is forced.
    if face == "Arial" { try await style("article { font-family: Arial !important; }", on: paper) }
    return (desk.door.rules, paper)
  }

  private func style(_ css: String, on paper: ReportPaper) async throws {
    try await paper.run(
      "document.head.appendChild(document.createElement('style')).textContent = css; document.body.offsetHeight",
      ["css": css])
  }

  /// How the heights on the Mac differ from Chrome's by more than half a pixel. A wrapped line is 17.
  private func apart(_ paper: ReportPaper, _ rules: Rules, face: String) async throws -> [String] {
    try await paper.run("document.body.innerHTML = html", ["html": rules.reportsToMeasure(given.reports)])
    let answer = try await paper.run("\(paper.script)\nreturn JSON.stringify(readTalls(document))")
    let drawn = try JSONDecoder().decode([Drawn].self, from: Data(try #require(answer as? String).utf8))
    try #require(drawn.count == given.reports.count)
    let web = try #require(given.talls[face])
    return try zip(given.reports, drawn).flatMap { report, drawn in
      let (mine, kept) = (drawn.talls, try #require(web[report.name]))
      try #require(mine.count == kept.count)
      return zip(mine, kept).enumerated().compactMap { at, pair in
        let isSame = pair.0.count == pair.1.count && zip(pair.0, pair.1).allSatisfy { abs($0 - $1) <= 0.5 }
        return isSame ? nil : "\(report.name), block \(at): \(pair.0), not \(pair.1)"
      }
    }
  }

  /// Prints over a window of the teacher's, not the hidden one, and says what is wrong with the PDF.
  private func faults(_ paper: ReportPaper, _ sides: Sides, _ size: Rules.PaperSize, face: String) async throws
    -> [String]
  {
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
      let faces = typefaces(of: page)
      let isIn = faces.allSatisfy { $0.contains(face.filter { $0 != " " }) } && faces.isEmpty == side.pieces.isEmpty
      if !isIn { found.append("printed in \(faces)") }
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
    if hasHeading(report, pieces), !hasShading(page) { faults.append("no shading") }
    return faults
  }

  /// The typefaces the PDF itself names for the page, such as "ABCDEF+HelveticaNeue-Bold".
  private func typefaces(of page: PDFPage) -> [String] {
    var resources: CGPDFDictionaryRef?
    var fonts: CGPDFDictionaryRef?
    guard let dictionary = page.pageRef?.dictionary,
      CGPDFDictionaryGetDictionary(dictionary, "Resources", &resources), let resources,
      CGPDFDictionaryGetDictionary(resources, "Font", &fonts), let fonts
    else { return [] }
    var names: [String] = []
    CGPDFDictionaryApplyBlock(
      fonts,
      { _, object, _ in
        var font: CGPDFDictionaryRef?
        var name: UnsafePointer<CChar>?
        if CGPDFObjectGetValue(object, .dictionary, &font), let font,
          CGPDFDictionaryGetName(font, "BaseFont", &name), let name
        {
          names.append(String(cString: name))
        }
        return true
      }, nil)
    return names
  }

  private func hasHeading(_ report: Rules.PaperReport, _ pieces: [Rules.PaperPiece]) -> Bool {
    pieces.contains { piece in
      report.blocks[Int(piece.block)].rows.dropFirst(Int(piece.from)).prefix(Int(piece.to - piece.from))
        .contains(where: \.isHeading)
    }
  }

  /// A grey bar across the page: nine greys in a row, down a line in the margin inside the last column, where no word is.
  private func hasShading(_ page: PDFPage) -> Bool {
    let size = page.bounds(for: .mediaBox).size
    guard let picture = page.thumbnail(of: size, for: .mediaBox).tiffRepresentation.flatMap(NSBitmapImageRep.init)
    else { return false }
    let x = Int(Double(picture.pixelsWide) * 574 / 612)
    var inARow = 0
    return (0..<picture.pixelsHigh).contains {
      let white = picture.colorAt(x: x, y: $0)?.usingColorSpace(.deviceGray)?.whiteComponent ?? 1
      inARow = white > 0.7 && white < 0.95 ? inARow + 1 : 0
      return inARow == 9
    }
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
    #expect(try await apart(paper, rules, face: one.face) == [])
    let sides = try await paper.fill(given.reports, on: one.size, rules)
    let web = try #require(given.sides["\(one.face), \(one.size.rawValue)"])
    try #require(sides.count == 27)
    for (report, sides) in zip(given.reports, sides) {
      #expect(inShort(report, sides) == web[report.name], "\(report.name)")
      #expect(sides.count.isMultiple(of: 2) && !sides.joined().contains(where: \.isTooLong))
    }
    #expect(try await faults(paper, sides, one.size, face: one.face) == [])
  }

  // A side a hair too tall, shading left to the Mac and a block left out are each caught.
  @Test func catchesAPlantedFault() async throws {
    let (rules, paper) = try await open(face: "Arial")
    defer { paper.close() }
    let sides = try await paper.fill(given.reports, on: .letter, rules)
    try await style("article { height: calc(11in + 1px) !important; }", on: paper)
    let tooTall = try await faults(paper, sides, .letter, face: "Arial")
    #expect(tooTall.count == 1 && tooTall[0].hasSuffix("pages, not \(sides.joined().count)"))
    try await style("article { height: calc(11in - 2px) !important; }", on: paper)
    try await style("article { print-color-adjust: economy !important; }", on: paper)
    let headed = zip(given.reports, sides).flatMap { report, sides in
      sides.enumerated().filter { hasHeading(report, $1) }.map { "\(report.name), side \($0.offset + 1): no shading" }
    }
    #expect(try await faults(paper, sides, .letter, face: "Arial") == headed)
    try await style("article { print-color-adjust: exact !important; }", on: paper)
    try await paper.run("document.querySelector('[data-block]:nth-child(2)').remove()")
    #expect(try await faults(paper, sides, .letter, face: "Arial") == ["Ada Fenwick, side 1: other words"])
  }

  // One more line in one comment leaves every block on its side, and is still told from Chrome's list.
  @Test func tellsOneMoreLine() async throws {
    let (rules, paper) = try await open(face: "Arial")
    defer { paper.close() }
    try await style("[data-report]:first-child [data-block]:nth-of-type(2) { padding-bottom: 17px; }", on: paper)
    let apart = try await apart(paper, rules, face: "Arial")
    #expect(apart.count == 1 && apart[0].hasPrefix("Ada Fenwick, block 2: "))
  }
}
