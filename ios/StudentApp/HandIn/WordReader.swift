import FullVisionKit
import Foundation
import StudentAPI

/// Reads one small part of a Word file: each element's name and attributes, in order.
private final class Walk: NSObject, XMLParserDelegate {
  private let each: (String, [String: String]) -> Void
  init(_ data: Data?, each: @escaping (String, [String: String]) -> Void) {
    self.each = each
    super.init()
    guard let data else { return }
    let parser = XMLParser(data: data)
    parser.delegate = self
    parser.parse()
  }
  func parser(
    _ parser: XMLParser, didStartElement name: String, namespaceURI: String?, qualifiedName: String?,
    attributes: [String: String]
  ) { each(name, attributes) }
}

/// Each style's name by its id: Title, Subtitle, heading 1 and the rest.
struct StyleNames {
  private(set) var names: [String: String] = [:]
  init(_ data: Data?) {
    var id: String?
    var found: [String: String] = [:]
    _ = Walk(data) { name, at in
      if name == "w:style" { id = at["w:styleId"] }
      if name == "w:name", let id, let value = at["w:val"] { found[id] = value.lowercased() }
    }
    names = found
  }

  /// h1 for a title or the first heading, h2 for a subtitle or any heading under it, else p.
  func kind(_ id: String?) -> String {
    guard let id else { return "p" }
    let name = names[id] ?? id.lowercased()
    if name == "title" || name == "heading 1" || name == "heading1" { return "h1" }
    return name == "subtitle" || name.hasPrefix("heading") ? "h2" : "p"
  }
}

/// Whether each list is numbered or bulleted, by its id and level.
struct Numbering {
  private var formats: [String: [String: String]] = [:]
  private var lists: [String: String] = [:]
  init(_ data: Data?) {
    var abstract: String?, list: String?, level: String?
    var formats: [String: [String: String]] = [:], lists: [String: String] = [:]
    _ = Walk(data) { name, at in
      switch name {
      case "w:abstractNum": abstract = at["w:abstractNumId"]
      case "w:lvl": level = at["w:ilvl"]
      case "w:numFmt": if let abstract, let level { formats[abstract, default: [:]][level] = at["w:val"] }
      case "w:num": list = at["w:numId"]
      case "w:abstractNumId": if let list, let value = at["w:val"] { lists[list] = value }
      default: break
      }
    }
    (self.formats, self.lists) = (formats, lists)
  }

  func isNumbered(_ list: String, level: Int) -> Bool {
    let format = lists[list].flatMap { formats[$0]?[String(level)] } ?? "bullet"
    return format != "bullet" && format != "none"
  }
}

/// Each link's address by its id.
struct Links {
  private(set) var targets: [String: String] = [:]
  init(_ data: Data?) {
    var found: [String: String] = [:]
    _ = Walk(data) { name, at in
      if name == "Relationship", at["TargetMode"] == "External", let id = at["Id"] { found[id] = at["Target"] }
    }
    targets = found
  }
}

/// word/document.xml as the writing's blocks.
final class DocumentReader: NSObject, XMLParserDelegate {
  private(set) var blocks: [WritingBlock] = []
  private let styles: StyleNames, numbering: Numbering, links: Links
  private var style: String?, list: String?, level = 0
  private var runs: [WritingRun] = []
  private var marks = WritingRun(x: "")
  private var inRun = false, inText = false, math = 0
  private var text = ""
  private var link: String?
  private var tables = 0
  private var rows: [[WritingItem]] = [], row: [WritingItem] = [], cell: [WritingRun] = []
  private var pictures = 0, equations = 0

  init(styles: StyleNames, numbering: Numbering, links: Links) {
    (self.styles, self.numbering, self.links) = (styles, numbering, links)
  }

  /// What did not come across, as a sentence.
  var left: String? {
    let parts = [
      pictures == 0 ? nil : pictures == 1 ? "1 picture" : "\(pictures) pictures",
      equations == 0 ? nil : equations == 1 ? "1 equation" : "\(equations) equations",
    ].compactMap { $0 }
    guard !parts.isEmpty else { return nil }
    return parts.joined(separator: " and ") + " didn’t come across."
  }

  func parser(
    _ parser: XMLParser, didStartElement name: String, namespaceURI: String?, qualifiedName: String?,
    attributes at: [String: String]
  ) {
    let on = at["w:val"].map { $0 != "0" && $0 != "false" && $0 != "none" } ?? true
    switch name {
    case "w:p": (style, list, level, runs) = (nil, nil, 0, [])
    case "w:pStyle": style = at["w:val"]
    case "w:numId": list = at["w:val"]
    case "w:ilvl": level = Int(at["w:val"] ?? "") ?? 0
    case "w:r": (inRun, marks) = (true, WritingRun(x: ""))
    case "w:b": if inRun { marks.b = on ? true : nil }
    case "w:i": if inRun { marks.i = on ? true : nil }
    case "w:u": if inRun { marks.u = on ? true : nil }
    case "w:t": (inText, text) = (true, "")
    case "w:tab": add("    ")
    case "w:br", "w:cr": add(" ")
    case "w:hyperlink": link = at["r:id"].flatMap { links.targets[$0] }
    case "w:tbl": if tables == 0 { rows = [] }; tables += 1
    case "w:tr": row = []
    case "w:tc": cell = []
    case "w:drawing", "w:pict": pictures += 1
    case "m:oMath": (equations, math) = (equations + 1, math + 1)
    default: break
    }
  }

  func parser(_ parser: XMLParser, foundCharacters string: String) { if inText { text += string } }

  func parser(_ parser: XMLParser, didEndElement name: String, namespaceURI: String?, qualifiedName: String?) {
    switch name {
    case "w:t":
      inText = false
      add(text)
    case "w:r": inRun = false
    case "w:hyperlink": link = nil
    case "m:oMath": math -= 1
    case "w:p": tables > 0 ? (cell += (cell.isEmpty || runs.isEmpty ? [] : [WritingRun(x: " ")]) + runs) : finish()
    case "w:tc": row.append(WritingItem(c: cell))
    case "w:tr": if rows.count < 100 { rows.append(Array(row.prefix(20))) }
    case "w:tbl":
      tables -= 1
      if tables == 0, !rows.isEmpty {
        let wide = rows.map(\.count).max() ?? 1
        blocks.append(
          WritingBlock(t: "table", rows: rows.map { $0 + Array(repeating: WritingItem(c: []), count: wide - $0.count) })
        )
      }
    default: break
    }
  }

  /// Words in the run being read, joined to the run before when they look the same.
  private func add(_ words: String) {
    guard math == 0 else { return }
    let clean = String(words.unicodeScalars.filter { $0.properties.generalCategory != .control })
    guard !clean.isEmpty else { return }
    var run = marks
    run.x = clean
    run.a = link
    if var last = runs.last,
      {
        var bare = last; bare.x = ""; return bare
      }()
        == {
          var bare = run; bare.x = ""; return bare
        }()
    {
      last.x += clean
      runs[runs.count - 1] = last
    } else {
      runs.append(run)
    }
  }

  private func finish() {
    guard runs.contains(where: { !$0.x.trimmingCharacters(in: .whitespaces).isEmpty }) else { return }
    if let list, list != "0" {
      let t = numbering.isNumbered(list, level: level) ? "ol" : "ul"
      let item = WritingItem(c: runs, lvl: level > 0 ? min(3, level) : nil)
      if blocks.last?.t == t, var last = blocks.popLast() {
        last.items = (last.items ?? []) + [item]
        blocks.append(last)
      } else {
        blocks.append(WritingBlock(t: t, items: [item]))
      }
      return
    }
    let kind = styles.kind(style)
    blocks.append(
      WritingBlock(
        t: kind,
        c: kind == "p"
          ? runs
          : runs.map {
            var run = $0; run.b = nil; return run
          }))
  }
}
