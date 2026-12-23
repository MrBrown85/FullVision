import Foundation

/// What a crash report may carry, as shared/sentry-init.js decides it for the web page: reports go to Sentry's EU
/// region and student data stays in Canada, so ids, emails, tokens, codes, dates, student numbers, quoted values and
/// anything after a URL's ? or # are masked. The same rules, in the same order.
enum Scrub {
  /// An error message or a breadcrumb's words (scrubText).
  static func text(_ text: String) -> String {
    var out = dropImages(text)
    out = replace(urlRE, in: out) { url($0[0]) }
    out = sub(#"^(Non-Error (?:promise rejection|exception) captured with value: )[\s\S]*$"#, "$1[value]", out)
    out = replace(re(#"(captured as [a-z ]*with keys: )([\s\S]*)$"#), in: out) { groups in
      groups[1]
        + groups[2].split(separator: /,\s*/).map { $0.wholeMatch(of: /[a-z_$][\w$]*/) != nil ? String($0) : "[key]" }
        .joined(separator: ", ")
    }
    out = sub(#"(, )[\s\S]*( is not valid JSON)"#, "$1\"[value]\"$2", out)
    out = sub(#"\)=\([^)]*\)"#, ")=([value])", out)
    out = sub(#"(Failing row contains )\([\s\S]*\)"#, "$1([value])", out)
    out = sub(#": "[^"]*""#, ": \"[value]\"", out)
    out = replace(re(#""([^"]*)""#), in: out) { quoted("\"", $0[1]) }
    out = replace(re(#"(^|[^\w])'([^']*)'(?!\w)"#), in: out) { $0[1] + quoted("'", $0[2]) }
    return mask(out)
  }

  /// A URL keeps its address and path only (scrubUrl).
  static func url(_ url: String) -> String {
    mask(String(url.split(separator: /[?#]/, maxSplits: 1, omittingEmptySubsequences: false).first ?? ""))
  }

  /// Ids, emails, tokens, codes, dates and student numbers, wherever they appear (mask).
  static func mask(_ text: String) -> String {
    var out = dropImages(text)
    for (pattern, with) in masks { out = sub(pattern, with, out, caseless: pattern == emailPattern) }
    return out
  }

  static func dropImages(_ text: String) -> String {
    sub(#"[A-Za-z0-9+/]{120,}={0,2}"#, "[data]", sub(#"\bdata:[^\s"'<>()]*"#, "[data]", text, caseless: true))
  }

  /// A quoted word that reads like code stays; anything else quoted could be a value someone typed.
  static func quoted(_ quote: String, _ inner: String) -> String {
    inner.wholeMatch(of: /[a-z_$][\w$]*/) != nil ? quote + inner + quote : quote + "[value]" + quote
  }

  static let emailPattern = #"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}"#
  static let codeLetters = "[A-HJKMNP-RT-Z2-46-9]"
  static let masks: [(String, String)] = [
    (emailPattern, "[email]"),
    (#"\beyJ[\w-]*\.[\w-]+(?:\.[\w-]+)?"#, "[token]"),
    (#"(?i)\b(\w*(?:token|code|key|secret|pass)\w*)=[^&\s]+"#, "$1=[value]"),
    (#"(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b"#, "[id]"),
    (#"\b\#(codeLetters){4}-\#(codeLetters){4}\b"#, "[code]"),
    (#"\b\#(codeLetters){3}-\#(codeLetters){3}\b"#, "[code]"),
    (#"\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}/\d{2,4})\b"#, "[date]"),
    (#"\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{24,}\b"#, "[token]"),
    (#"\b\d{6,}\b"#, "[number]"),
  ]
  static let urlRE = re(#"\b(?:https?|wss?)://[^\s"'<>()]+"#, caseless: true)

  static func re(_ pattern: String, caseless: Bool = false) -> NSRegularExpression {
    // The patterns above are fixed and tested (ScrubTests): one that does not compile is a mistake made here.
    // swiftlint:disable:next force_try
    try! NSRegularExpression(pattern: pattern, options: caseless ? [.caseInsensitive] : [])
  }

  static func sub(_ pattern: String, _ template: String, _ text: String, caseless: Bool = false) -> String {
    let all = NSRange(text.startIndex..., in: text)
    return re(pattern, caseless: caseless).stringByReplacingMatches(in: text, range: all, withTemplate: template)
  }

  /// Each match replaced by what `with` makes of its groups (0 is the whole match; a group that took no part is "").
  static func replace(_ re: NSRegularExpression, in text: String, with: ([String]) -> String) -> String {
    var out = ""
    var last = text.startIndex
    for match in re.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
      guard let whole = Range(match.range, in: text) else { continue }
      let groups = (0..<match.numberOfRanges).map { i in
        Range(match.range(at: i), in: text).map { String(text[$0]) } ?? ""
      }
      out += text[last..<whole.lowerBound] + with(groups)
      last = whole.upperBound
    }
    return out + text[last...]
  }
}
