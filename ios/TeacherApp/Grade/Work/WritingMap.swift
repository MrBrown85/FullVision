import FullVisionKit
import Foundation

/// Where a comment's places, counted in the web page's plain text by character code, fall in the text on screen, and
/// back. A table is one character on screen, so a comment anywhere in it is on all of it.
struct WritingMap {
  private struct Piece { let plain: Range<Int>, shown: Range<Int>, isTable: Bool, text: String }
  private let pieces: [Piece]
  let plain: [Unicode.Scalar]

  init(_ body: WritingBody, plain: String) {
    self.plain = Array(plain.unicodeScalars)
    var made: [Piece] = []
    var (from, at) = (0, 0)
    func add(_ text: String, table: Bool = false) {
      let (long, wide) = (text.unicodeScalars.count, table ? 1 : text.utf16.count)
      made.append(Piece(plain: from..<(from + long), shown: at..<(at + wide), isTable: table, text: text))
      (from, at) = (from + long + 1, at + wide + 1)
    }
    let words = { (runs: [WritingRun]) in runs.map(\.x).joined() }
    for block in body.blocks {
      if let items = block.items {
        for item in items { add(words(item.c)) }
      } else if let rows = block.rows {
        add(rows.map { $0.map { words($0.c) }.joined(separator: "\t") }.joined(separator: "\n"), table: true)
      } else {
        add(words(block.c ?? []))
      }
    }
    pieces = made
  }

  func shown(_ range: Range<Int>) -> NSRange {
    let ranges = pieces.compactMap { piece -> Range<Int>? in
      let here = range.clamped(to: piece.plain)
      guard !here.isEmpty else { return nil }
      guard !piece.isTable else { return piece.shown }
      let units = { (count: Int) in
        String(String.UnicodeScalarView(piece.text.unicodeScalars.prefix(count))).utf16.count
      }
      let from = piece.plain.lowerBound
      return
        (piece.shown.lowerBound + units(here.lowerBound - from))..<(piece.shown.lowerBound
        + units(here.upperBound - from))
    }
    guard let first = ranges.first, let last = ranges.last else { return NSRange(location: 0, length: 0) }
    return NSRange(first.lowerBound..<last.upperBound)
  }

  func plain(_ range: NSRange) -> Range<Int>? {
    let picked = range.lowerBound..<range.upperBound
    let ranges = pieces.compactMap { piece -> Range<Int>? in
      let here = picked.clamped(to: piece.shown)
      guard !here.isEmpty else { return nil }
      guard !piece.isTable else { return piece.plain }
      let count = { (units: Int) in
        String(decoding: Array(piece.text.utf16.prefix(units)), as: UTF16.self).unicodeScalars.count
      }
      let from = piece.shown.lowerBound
      return
        (piece.plain.lowerBound + count(here.lowerBound - from))..<(piece.plain.lowerBound
        + count(here.upperBound - from))
    }
    guard let first = ranges.first, let last = ranges.last, !first.isEmpty else { return nil }
    return first.lowerBound..<last.upperBound
  }

  /// The words a comment is on, shortened.
  func quote(_ range: Range<Int>) -> String {
    var view = String.UnicodeScalarView()
    view.append(contentsOf: plain[range.clamped(to: 0..<plain.count)])
    let words = String(view).split(whereSeparator: \.isWhitespace).joined(separator: " ")
    return words.count > 140 ? words.prefix(139) + "…" : words
  }
}
