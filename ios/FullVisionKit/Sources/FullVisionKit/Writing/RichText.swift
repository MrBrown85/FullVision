import UIKit

extension NSAttributedString.Key {
  /// A highlight set on the web page: y, g, b or p. Kept as it is.
  static let fvHighlight = NSAttributedString.Key("ca.fullvision.highlight")
  /// Raised or lowered text set on the web page: "sup" or "sub". Kept as it is.
  static let fvRaise = NSAttributedString.Key("ca.fullvision.raise")
}

extension NSTextList.MarkerFormat {
  /// 1., 2., 3., as Notes and Pages number a list.
  static let numbered = NSTextList.MarkerFormat("{decimal}.")
}

/// A table in the writing: one paragraph of its own, drawn as a grid, opened to change it (HandIn/TableEditor.swift).
final class TableMark: NSTextAttachment {
  var rows: [[WritingItem]] = []
}

/// Write It Here as Apple's own rich text, and back (Colin, Dec 19: "it should look like a word processor"). The writing
/// is the web page's document (shared/writing-model.ts): Title and Heading, bold, italic and underline, bulleted and
/// numbered lists four levels deep, tables, and links. What the app cannot set (a highlight, raised text) is kept.
public enum RichText {
  static func font(_ kind: String) -> UIFont {
    switch kind {
    case "h1": UIFont.systemFont(ofSize: UIFont.preferredFont(forTextStyle: .title1).pointSize, weight: .bold)
    case "h2": UIFont.systemFont(ofSize: UIFont.preferredFont(forTextStyle: .title3).pointSize, weight: .semibold)
    default: UIFont.preferredFont(forTextStyle: .body)
    }
  }

  /// A paragraph's own look: its font, colour and spacing, and for a heading, its kind.
  static func base(_ kind: String, lists: [NSTextList] = []) -> [NSAttributedString.Key: Any] {
    let style = NSMutableParagraphStyle()
    style.paragraphSpacing = kind == "p" && lists.isEmpty ? 8 : 4
    style.paragraphSpacingBefore = kind == "p" ? 0 : 8
    style.textLists = lists
    return [.font: font(kind), .foregroundColor: UIColor.label, .paragraphStyle: style]
  }

  /// A paragraph's kind from its font, as Apple's formatting panel sets it: Title, Heading or Body.
  static func kind(_ font: UIFont?) -> String {
    guard let size = font?.pointSize else { return "p" }
    if size >= RichText.font("h1").pointSize - 0.5 { return "h1" }
    return size >= RichText.font("h2").pointSize - 0.5 ? "h2" : "p"
  }

  /// Title, Heading and Body in Apple's formatting panel.
  static var styles: [UITextFormattingViewController.FormattingStyle] {
    [("h1", "Title"), ("h2", "Heading"), ("p", "Body")].map { key, title in
      UITextFormattingViewController.FormattingStyle(
        styleKey: key, title: LocalizedStringResource(stringLiteral: title), attributes: base(key))
    }
  }

  // MARK: To rich text

  public static func string(_ body: WritingBody, width: CGFloat) -> NSAttributedString {
    var paragraphs: [NSAttributedString] = []
    for block in body.blocks {
      switch block.t {
      case "ul", "ol":
        let lists = (0...3).map { _ in NSTextList(markerFormat: block.t == "ol" ? .numbered : .disc, options: 0) }
        for item in block.items ?? [] {
          let level = min(3, max(0, item.lvl ?? 0))
          paragraphs.append(line(item.c, base("p", lists: Array(lists[0...level]))))
        }
      case "table":
        let mark = TableMark()
        mark.rows = block.rows ?? []
        draw(mark, width: width)
        let table = NSMutableAttributedString(attachment: mark)
        table.addAttributes(base("p"), range: NSRange(location: 0, length: table.length))
        paragraphs.append(table)
      default: paragraphs.append(line(block.c ?? [], base(block.t == "h1" || block.t == "h2" ? block.t : "p")))
      }
    }
    let out = NSMutableAttributedString()
    for (at, paragraph) in paragraphs.enumerated() {
      out.append(paragraph)
      guard at < paragraphs.count - 1 else { continue }
      var after = paragraph.length > 0 ? paragraph.attributes(at: paragraph.length - 1, effectiveRange: nil) : [:]
      after[.attachment] = nil
      out.append(NSAttributedString(string: "\n", attributes: after))
    }
    return out
  }

  private static func line(_ runs: [WritingRun], _ base: [NSAttributedString.Key: Any]) -> NSAttributedString {
    let out = NSMutableAttributedString()
    let plain = base[.font] as? UIFont ?? font("p")
    for run in runs {
      var look = base
      var traits = plain.fontDescriptor.symbolicTraits
      if run.b == true { traits.insert(.traitBold) }
      if run.i == true { traits.insert(.traitItalic) }
      var font =
        plain.fontDescriptor.withSymbolicTraits(traits).map { UIFont(descriptor: $0, size: plain.pointSize) } ?? plain
      if run.u == true { look[.underlineStyle] = NSUnderlineStyle.single.rawValue }
      if let link = run.a.flatMap(URL.init(string:)) { look[.link] = link }
      if let tint = run.h, let colour = highlights[tint] {
        (look[.fvHighlight], look[.backgroundColor]) = (tint, colour)
      }
      if run.sup == true || run.sub == true {
        font = font.withSize(plain.pointSize * 0.75)
        (look[.fvRaise], look[.baselineOffset]) = (run.sup == true ? "sup" : "sub", run.sup == true ? 6 : -3)
      }
      look[.font] = font
      out.append(NSAttributedString(string: run.x, attributes: look))
    }
    if runs.isEmpty { out.append(NSAttributedString(string: "", attributes: base)) }
    return out
  }

  static let highlights: [String: UIColor] = [
    "y": UIColor(red: 1, green: 0.953, blue: 0.639, alpha: 1),
    "g": UIColor(red: 0.788, green: 0.941, blue: 0.812, alpha: 1),
    "b": UIColor(red: 0.812, green: 0.894, blue: 1, alpha: 1),
    "p": UIColor(red: 1, green: 0.839, blue: 0.906, alpha: 1),
  ]

  // MARK: Back to the writing

  public static func body(_ text: NSAttributedString) -> WritingBody {
    var blocks: [WritingBlock] = []
    let whole = text.string as NSString
    whole.enumerateSubstrings(
      in: NSRange(location: 0, length: whole.length), options: [.byParagraphs, .substringNotRequired]
    ) { _, range, enclosing, _ in
      let at = range.length > 0 ? range.location : min(enclosing.location, max(0, text.length - 1))
      let look = text.length > 0 ? text.attributes(at: at, effectiveRange: nil) : [:]
      var table: TableMark?
      if range.length > 0 {
        text.enumerateAttribute(.attachment, in: range) { mark, _, stop in
          if let mark = mark as? TableMark { (table, stop.pointee) = (mark, true) }
        }
      }
      if let table {
        blocks.append(WritingBlock(t: "table", rows: table.rows))
        let words = runs(text, range, heading: false)
        if !words.isEmpty { blocks.append(WritingBlock(t: "p", c: words)) }
        return
      }
      let lists = (look[.paragraphStyle] as? NSParagraphStyle)?.textLists ?? []
      let kind = lists.isEmpty ? Self.kind(look[.font] as? UIFont) : "p"
      let words = runs(text, range, heading: kind != "p")
      if let first = lists.first {
        let t = first.isOrdered ? "ol" : "ul"
        let item = WritingItem(c: words, lvl: lists.count > 1 ? min(3, lists.count - 1) : nil)
        if blocks.last?.t == t, var last = blocks.popLast() {
          last.items = (last.items ?? []) + [item]
          blocks.append(last)
        } else {
          blocks.append(WritingBlock(t: t, items: [item]))
        }
      } else {
        blocks.append(WritingBlock(t: kind, c: words))
      }
    }
    return WritingBody(v: 1, blocks: blocks)
  }

  /// A paragraph's runs, each with its marks, the ones with the same marks joined. Nothing that cannot be seen is kept.
  private static func runs(_ text: NSAttributedString, _ range: NSRange, heading: Bool) -> [WritingRun] {
    var out: [WritingRun] = []
    text.enumerateAttributes(in: range) { look, part, _ in
      let words = String(
        (text.string as NSString).substring(with: part).replacing("\t", with: "    ").unicodeScalars.filter {
          $0.properties.generalCategory != .control && $0 != "\u{FFFC}"
        })
      guard !words.isEmpty else { return }
      let traits = (look[.font] as? UIFont)?.fontDescriptor.symbolicTraits ?? []
      var run = WritingRun(x: words)
      if traits.contains(.traitBold), !heading { run.b = true }
      if traits.contains(.traitItalic) { run.i = true }
      if (look[.underlineStyle] as? Int ?? 0) != 0 { run.u = true }
      if let link = look[.link] { run.a = (link as? URL)?.absoluteString ?? link as? String }
      run.h = look[.fvHighlight] as? String
      if let raise = look[.fvRaise] as? String {
        (run.sup, run.sub) = (raise == "sup" ? true : nil, raise == "sub" ? true : nil)
      }
      var marks = run
      marks.x = ""
      if var last = out.last,
        {
          var bare = last; bare.x = ""; return bare
        }() == marks
      {
        last.x += words
        out[out.count - 1] = last
      } else {
        out.append(run)
      }
    }
    return out
  }

  // MARK: A table, drawn

  /// The grid as a picture as wide as the page, each cell's words wrapped in it.
  static func draw(_ mark: TableMark, width: CGFloat) {
    let columns = max(1, mark.rows.map(\.count).max() ?? 1)
    let wide = max(240, width)
    let cell = wide / CGFloat(columns)
    let font = UIFont.preferredFont(forTextStyle: .subheadline)
    let bold = UIFont.systemFont(ofSize: font.pointSize, weight: .semibold)
    let light = UITraitCollection(userInterfaceStyle: .light)
    let words = mark.rows.map { row in
      (0..<columns).map { at in at < row.count ? row[at].c.map(\.x).joined() : "" }
    }
    let heights = words.enumerated().map { row, line in
      line.map { text in
        (text.isEmpty ? " " : text as NSString).boundingRect(
          with: CGSize(width: cell - 16, height: .greatestFiniteMagnitude), options: .usesLineFragmentOrigin,
          attributes: [.font: row == 0 ? bold : font], context: nil
        ).height.rounded(.up) + 16
      }.max() ?? 32
    }
    let tall = max(32, heights.reduce(0, +)) + 1
    mark.image = UIGraphicsImageRenderer(size: CGSize(width: wide, height: tall)).image { context in
      UIColor.white.setFill()
      context.fill(CGRect(x: 0, y: 0, width: wide, height: tall))
      var top: CGFloat = 0
      for (row, (line, height)) in zip(words, heights).enumerated() {
        for (at, text) in line.enumerated() {
          (text as NSString).draw(
            with: CGRect(x: CGFloat(at) * cell, y: top, width: cell, height: height).insetBy(dx: 8, dy: 8),
            options: .usesLineFragmentOrigin,
            attributes: [.font: row == 0 ? bold : font, .foregroundColor: UIColor.label.resolvedColor(with: light)],
            context: nil)
        }
        top += height
      }
      let lines = UIBezierPath()
      let rules = heights.reduce(into: [CGFloat(0)]) { $0.append($0.last! + $1) }
      for y in rules {
        lines.move(to: CGPoint(x: 0, y: y + 0.5))
        lines.addLine(to: CGPoint(x: wide, y: y + 0.5))
      }
      for at in 0...columns {
        let x = min(wide - 0.5, CGFloat(at) * cell + 0.5)
        lines.move(to: CGPoint(x: x, y: 0))
        lines.addLine(to: CGPoint(x: x, y: tall))
      }
      UIColor.systemGray3.resolvedColor(with: light).setStroke()
      lines.lineWidth = 1
      lines.stroke()
    }
    mark.bounds = CGRect(x: 0, y: -4, width: wide, height: tall)
  }
}
