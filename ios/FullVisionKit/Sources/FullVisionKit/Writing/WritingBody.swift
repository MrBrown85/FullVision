import SwiftUI

/// A writing in the web page's own document (shared/writing-model.ts): the same JSON, member for member, as the server
/// sends and takes, so the students' app and the teacher's read and keep it as the web page does.
public struct WritingBody: Codable, Hashable, Sendable {
  /// 1.
  public var v: Int
  public var blocks: [WritingBlock]

  public init(v: Int, blocks: [WritingBlock]) { (self.v, self.blocks) = (v, blocks) }
}

public struct WritingBlock: Codable, Hashable, Sendable {
  /// p, h1, h2, ul, ol or table.
  public var t: String
  /// For p, h1 and h2.
  public var c: [WritingRun]?
  /// For ul and ol.
  public var items: [WritingItem]?
  /// For table.
  public var rows: [[WritingItem]]?

  public init(t: String, c: [WritingRun]? = nil, items: [WritingItem]? = nil, rows: [[WritingItem]]? = nil) {
    (self.t, self.c, self.items, self.rows) = (t, c, items, rows)
  }
}

public struct WritingItem: Codable, Hashable, Sendable {
  public var c: [WritingRun]
  /// How far in, 0 to 3.
  public var lvl: Int?

  public init(c: [WritingRun], lvl: Int? = nil) { (self.c, self.lvl) = (c, lvl) }
}

/// b, i, u, sup and sub are true or left out.
public struct WritingRun: Codable, Hashable, Sendable {
  /// Words with no control character.
  public var x: String
  public var b: Bool?
  public var i: Bool?
  public var u: Bool?
  public var sup: Bool?
  public var sub: Bool?
  /// A highlight: y, g, b or p.
  public var h: String?
  /// A link.
  public var a: String?

  public init(
    x: String, b: Bool? = nil, i: Bool? = nil, u: Bool? = nil, sup: Bool? = nil, sub: Bool? = nil, h: String? = nil,
    a: String? = nil
  ) {
    (self.x, self.b, self.i, self.u, self.sup, self.sub, self.h, self.a) = (x, b, i, u, sup, sub, h, a)
  }
}

extension WritingBody {
  /// Each line a paragraph. A tab becomes spaces, and nothing else that cannot be seen is kept.
  public init(plain text: String) {
    let lines =
      text.isEmpty
      ? []
      : text.replacing("\r\n", with: "\n").replacing("\t", with: "    ").split(
        separator: "\n", omittingEmptySubsequences: false)
    self.init(
      v: 1,
      blocks: lines.map { line in
        let words = String(line.unicodeScalars.filter { $0.properties.generalCategory != .control })
        return WritingBlock(t: "p", c: words.isEmpty ? [] : [WritingRun(x: words)])
      })
  }

  /// Its words, when they are all there is to it.
  public var plain: String? {
    let bare = blocks.allSatisfy { block in block.t == "p" && (block.c ?? []).allSatisfy { $0 == WritingRun(x: $0.x) } }
    return bare ? blocks.map { ($0.c ?? []).map(\.x).joined() }.joined(separator: "\n") : nil
  }

  /// All its words, trimmed.
  public var words: String {
    lines.map { String($0.characters) }.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// To read: each paragraph, item and row as it looks.
  public var lines: [AttributedString] {
    blocks.flatMap { block -> [AttributedString] in
      if let items = block.items {
        return items.enumerated().map { at, item in
          let indent = String(repeating: "    ", count: item.lvl ?? 0)
          return AttributedString(indent + (block.t == "ol" ? "\(at + 1). " : "• ")) + Self.drawn(item.c)
        }
      }
      if let rows = block.rows {
        return rows.map { row in
          row.enumerated().reduce(into: AttributedString()) { line, cell in
            if cell.offset > 0 { line += AttributedString("  |  ") }
            line += Self.drawn(cell.element.c)
          }
        }
      }
      var line = Self.drawn(block.c ?? [])
      if block.t == "h1" { line.font = .title2.bold() }
      if block.t == "h2" { line.font = .headline }
      return [line]
    }
  }

  private static func drawn(_ runs: [WritingRun]) -> AttributedString {
    runs.reduce(into: AttributedString()) { line, run in
      var words = AttributedString(run.x)
      var look: InlinePresentationIntent = []
      if run.b == true { look.insert(.stronglyEmphasized) }
      if run.i == true { look.insert(.emphasized) }
      if !look.isEmpty { words.inlinePresentationIntent = look }
      if run.u == true { words.underlineStyle = .single }
      if run.sup == true || run.sub == true {
        words.font = .caption
        words.baselineOffset = run.sup == true ? 6 : -4
      }
      let tints: [String: UInt32] = ["y": 0xFFF3A3, "g": 0xC9F0CF, "b": 0xCFE4FF, "p": 0xFFD6E7]
      if let tint = run.h.flatMap({ tints[$0] }) { words.backgroundColor = Color(hex: tint) }
      if let link = run.a.flatMap(URL.init(string:)) { words.link = link }
      line += words
    }
  }
}
