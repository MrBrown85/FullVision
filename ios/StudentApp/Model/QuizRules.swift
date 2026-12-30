import Foundation
import StudentAPI

/// An answer as the server keeps it: a choice's ids, a boolean, a number, words, or each blank's or item's own.
enum JSON: Hashable, Codable, Sendable {
  case bool(Bool), number(Double), string(String), array([JSON]), object([String: JSON])

  init(from decoder: Decoder) throws {
    let one = try decoder.singleValueContainer()
    if let v = try? one.decode(Bool.self) {
      self = .bool(v)
    } else if let v = try? one.decode(Double.self) {
      self = .number(v)
    } else if let v = try? one.decode(String.self) {
      self = .string(v)
    } else if let v = try? one.decode([JSON].self) {
      self = .array(v)
    } else {
      self = .object(try one.decode([String: JSON].self))
    }
  }
  func encode(to encoder: Encoder) throws {
    var one = encoder.singleValueContainer()
    switch self {
    case .bool(let v): try one.encode(v)
    // A whole number goes as one, so 10 is not sent as 10.0.
    case .number(let v): if v == v.rounded(), abs(v) < 1e15 { try one.encode(Int64(v)) } else { try one.encode(v) }
    case .string(let v): try one.encode(v)
    case .array(let v): try one.encode(v)
    case .object(let v): try one.encode(v)
    }
  }
  /// An answer as the server sent it. nil for null or anything that is none of these.
  init?(_ data: Data?) {
    guard let data, let read = try? JSONDecoder().decode(JSON.self, from: data) else { return nil }
    self = read
  }

  var data: Data? { try? JSONEncoder().encode(self) }

  var string: String? { if case .string(let v) = self { v } else { nil } }
  var strings: [String]? {
    guard case .array(let all) = self else { return nil }
    let words = all.compactMap(\.string)
    return words.count == all.count ? words : nil
  }
  var pairs: [String: JSON]? { if case .object(let v) = self { v } else { nil } }
}

extension String {
  /// Trimmed as the server trims an answer (shared/quiz-try-rules.ts): ASCII spaces and no-break spaces.
  var answerTrimmed: String {
    trimmingCharacters(in: CharacterSet(charactersIn: " \t\n\u{0B}\u{0C}\r\u{00A0}\u{202F}"))
  }
}

/// One question of a quiz, read from the server's as the web page reads it (s/quiz-model.ts): one it cannot draw is
/// nil, and then the quiz says it can't open.
struct QuizItemQuestion: Identifiable, Hashable, Sendable {
  enum Kind: String, Sendable { case choice, trueFalse = "true_false", number, text, short, blanks, match, order }
  enum Part: Hashable, Sendable { case words(String), blank(String) }
  struct Choice: Hashable, Sendable {
    let id: String
    let text: String
  }
  struct Passage: Hashable, Sendable {
    let id: String
    let title: String
    let text: String
  }

  let id: String
  var number: Int
  let kind: Kind
  let prompt: String
  let points: Double
  let multiple: Bool
  let choices: [Choice]
  /// Fill in the Blanks: the sentence, and the Word Bank.
  var parts: [Part] = []
  var bank: [String] = []
  /// Matching: what is matched, and whether a match may be used twice.
  var items: [Choice] = []
  var reuse = false
  /// Number With a Unit: printed beside the box, or typed by the student; fractions taken.
  var unit = ""
  var unitHidden = false
  var fractions = false
  var hasBody = false
  /// Text: one line, and the four level descriptors of one assessed by level.
  var long = true
  var levels: [String] = []
  var passage: Passage?
  var picture: String?

  init?(
    id: String, number: Int, kind: String, prompt: String?, points: Double?, multiple: Bool, choices: [QuizChoice]?,
    body: QuizBody?, passage: QuizPassage?, picture: String?
  ) {
    guard let kind = Kind(rawValue: kind), let prompt, !prompt.trimmed.isEmpty, !id.isEmpty else { return nil }
    (self.id, self.number, self.kind, self.prompt) = (id, max(0, number), kind, prompt)
    self.points = max(0, points ?? 0)
    self.multiple = kind == .choice && multiple
    if [.choice, .match, .order].contains(kind) {
      let list = (choices ?? []).compactMap { c in c.text.map { Choice(id: c.id, text: $0) } }.prefix(20)
      guard list.count >= 2 else { return nil }
      self.choices = Array(list)
    } else {
      self.choices = []
    }
    switch kind {
    case .blanks:
      var ids = Set<String>()
      for part in body?.parts ?? [] {
        switch part {
        case .case1(let words) where !words.isEmpty: self.parts.append(.words(words))
        case .QuizBlank(let blank) where !ids.contains(blank.id):
          ids.insert(blank.id)
          self.parts.append(.blank(blank.id))
        default: return nil
        }
      }
      guard (1...20).contains(ids.count) else { return nil }
      bank = body?.bank ?? []
    case .match:
      items = (body?.items ?? []).filter { !$0.text.trimmed.isEmpty }.map { Choice(id: $0.id, text: $0.text) }
      guard (2...20).contains(items.count) else { return nil }
      reuse = body?.reuse == true
    case .number:
      if body?.unit_hidden == true { unitHidden = true } else { unit = body?.unit?.trimmed ?? "" }
      fractions = body?.fractions == true
      hasBody = unitHidden || !unit.isEmpty || fractions
    case .text:
      long = body?.long != false
      let given = body?.levels ?? []
      if given.count == 4, given.allSatisfy({ !$0.trimmed.isEmpty }) {
        levels = given.map { String($0.trimmed.prefix(300)) }
      }
    default: break
    }
    if let p = passage, !p.title.trimmed.isEmpty, !p.text.trimmed.isEmpty {
      self.passage = Passage(id: p.id, title: p.title.trimmed, text: p.text.trimmed)
    }
    self.picture = picture?.lowercased()
  }

  init?(_ q: QuizQuestion) {
    self.init(
      id: q.id, number: q.number, kind: q.kind, prompt: q.prompt, points: q.points, multiple: q.multiple,
      choices: q.choices, body: q.body, passage: q.passage, picture: q.picture)
  }

  var blankIds: [String] { parts.compactMap { if case .blank(let id) = $0 { id } else { nil } } }
  var byLevel: Bool { kind == .text && !levels.isEmpty }
  private func text(of id: String?) -> String { choices.first { $0.id == id }?.text ?? "—" }

  // MARK: What an answer is

  /// The answer this question can hold, or nil (s/quiz-model.ts, answerKept).
  func kept(_ v: JSON?) -> JSON? {
    guard let v else { return nil }
    switch kind {
    case .choice:
      guard let ids = v.strings else { return nil }
      var seen = Set<String>()
      let keep = ids.filter { id in choices.contains { $0.id == id } && seen.insert(id).inserted }
      return keep.isEmpty ? nil : .array(keep.map(JSON.string))
    case .trueFalse: if case .bool = v { return v } else { return nil }
    case .number:
      if case .number(let n) = v { return n.isFinite ? v : nil }
      guard hasBody, let words = v.string, read(words) != nil else { return nil }
      return .string(words.answerTrimmed)
    case .text, .short: return v.string.map { $0.answerTrimmed.isEmpty ? nil : v } ?? nil
    case .blanks: return keptBlanks(v)
    case .match: return keptMatches(v)
    case .order:
      guard let ids = v.strings, ids.count == choices.count, Set(ids) == Set(choices.map(\.id)) else { return nil }
      return v
    }
  }
  func isAnswered(_ v: JSON?) -> Bool { kept(v) != nil }

  /// An answer in the form the server keeps it (fv.quiz_answer), to tell whether two are the same one: words trimmed,
  /// empty blanks left out, and choices in one order whatever order they were pressed in.
  func asStored(_ v: JSON?) -> JSON? {
    switch kind {
    case .choice: return v?.strings.map { .array($0.sorted().map(JSON.string)) } ?? v
    case .blanks:
      let said = (v?.pairs ?? [:]).compactMapValues { $0.string?.answerTrimmed }.filter { !$0.value.isEmpty }
      return said.isEmpty ? nil : .object(said.mapValues(JSON.string))
    default:
      guard let words = v?.string?.answerTrimmed else { return v }
      return words.isEmpty ? nil : .string(words)
    }
  }

  /// The blanks' words, each to 200 letters, when at least one is filled in.
  private func keptBlanks(_ v: JSON) -> JSON? {
    guard let said = v.pairs else { return nil }
    var out: [String: JSON] = [:]
    for id in blankIds { if let words = said[id]?.string, words.count <= 200 { out[id] = .string(words) } }
    return out.values.contains { !($0.string ?? "").answerTrimmed.isEmpty } ? .object(out) : nil
  }

  /// Each item's match, when it is one of the choices.
  private func keptMatches(_ v: JSON) -> JSON? {
    guard let said = v.pairs else { return nil }
    var out: [String: JSON] = [:]
    for item in items {
      if let m = said[item.id]?.string, choices.contains(where: { $0.id == m }) { out[item.id] = .string(m) }
    }
    return out.isEmpty ? nil : .object(out)
  }

  /// The key's answer, or one counted as right, or nil (s/quiz-model.ts, keyKept).
  func keyKept(_ v: JSON?) -> JSON? {
    guard let v else { return nil }
    switch kind {
    case .short:
      if let one = v.string { return .array([.string(one)]) }
      return (v.strings?.isEmpty == false) ? v : nil
    case .blanks:
      guard let said = v.pairs else { return nil }
      var out: [String: JSON] = [:]
      for id in blankIds {
        if let w = said[id]?.string, !w.answerTrimmed.isEmpty {
          out[id] = .string(w)
        } else if let all = said[id]?.strings, !all.isEmpty {
          out[id] = .array(all.map(JSON.string))
        }
      }
      return out.isEmpty ? nil : .object(out)
    case .text: return nil
    default: return kept(v)
    }
  }

  /// An answer, or the key's, as words: what the student reads where it is shown and not drawn as a control.
  func words(_ v: JSON?) -> String {
    switch kind {
    case .short:
      if let all = v?.strings { return all.joined(separator: "; ") }
      return kept(v)?.string ?? ""
    case .blanks:
      guard let said = kept(v)?.pairs ?? keyKept(v)?.pairs else { return "" }
      return blankIds.map { id in
        let w = said[id].flatMap { $0.string ?? $0.strings?.first } ?? ""
        return w.trimmed.isEmpty ? "—" : w.trimmed
      }.joined(separator: " / ")
    case .match:
      guard let said = kept(v)?.pairs else { return "" }
      return items.map { $0.text + " → " + text(of: said[$0.id]?.string) }.joined(separator: "; ")
    case .order:
      guard let ids = kept(v)?.strings else { return "" }
      return ids.enumerated().map { "\($0.offset + 1). " + text(of: $0.element) }.joined(separator: "; ")
    case .number:
      switch kept(v) {
      case .string(let words): return words
      case .number(let n): return QuizNumber.figure(n, places: 12) + (unit.isEmpty ? "" : " " + unit)
      default: return ""
      }
    case .choice: return kept(v)?.strings?.map { text(of: $0) }.joined(separator: ", ") ?? ""
    case .trueFalse: if case .bool(let b) = kept(v) { return b ? "True" : "False" } else { return "" }
    case .text: return kept(v)?.string ?? ""
    }
  }

  // MARK: A number as typed

  /// The typed words as a number and the unit after it, or nil when this question doesn't take them
  /// (shared/quiz-number.ts, quizNumberRead).
  func read(_ typed: String) -> TypedNumber? {
    QuizNumber.read(typed, unitOK: !unit.isEmpty || unitHidden, fractions: fractions)
  }
  /// Under the box: "= 2.25" for a fraction, "Not a Number", or nothing.
  func readBack(_ typed: String) -> String {
    guard !typed.answerTrimmed.isEmpty else { return "" }
    if !hasBody { return QuizNumber.plain(typed) == nil ? "Type a number, like 3.5." : "" }
    guard let r = read(typed) else { return "Not a Number" }
    return r.fraction ? "= " + QuizNumber.figure(r.value, places: 2) : ""
  }
  /// What the box holds as an answer: a plain number, or with a body the words as typed. nil clears it.
  func typedValue(_ typed: String) -> JSON? {
    if hasBody { return read(typed) == nil ? nil : .string(QuizNumber.western(typed).answerTrimmed) }
    return QuizNumber.plain(typed).map(JSON.number)
  }
}

/// A number as a student typed it: its value, the unit after it, and whether it was a fraction.
struct TypedNumber {
  let value: Double
  let unit: String
  let fraction: Bool
}

enum QuizNumber {
  /// A plain number (s/quiz-model.ts, parseNumber): a decimal comma when it is the only one.
  static func plain(_ typed: String) -> Double? {
    var t = western(typed).trimmed
    if t.wholeMatch(of: /[-+]?[0-9]+,[0-9]+/) != nil { t = t.replacing(",", with: ".") }
    guard t.wholeMatch(of: /[-+]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][-+]?[0-9]+)?/) != nil, let n = Double(t), n.isFinite,
      abs(n) <= 1e12
    else { return nil }
    return n
  }

  static func read(_ typed: String, unitOK: Bool, fractions: Bool) -> TypedNumber? {
    let t = western(typed).answerTrimmed
    guard t.count <= 100,
      let m = t.wholeMatch(
        of: /([-+]?)\s*(?:([0-9]+)\s+([0-9]+)\/([0-9]+)|([0-9]+)\/([0-9]+)|([0-9]+(?:[.,][0-9]*)?|[.,][0-9]+))(.*)/)
    else { return nil }
    let unit = String(m.output.8).trimmed
    let fraction = m.output.2 != nil || m.output.5 != nil
    if (fraction && !fractions) || (!unit.isEmpty && !unitOK)
      || unit.first.map({ "0123456789/.,".contains($0) }) == true
    {
      return nil
    }
    let size: Double
    if fraction {
      let parts = m.output.2 != nil ? [m.output.2, m.output.3, m.output.4] : ["0", m.output.5, m.output.6]
      let read = parts.compactMap { $0.flatMap { Double($0) } }
      guard read.count == 3, read[2] != 0 else { return nil }
      let (whole, top, under) = (read[0], read[1], read[2])
      size = whole + top / under
    } else {
      guard let n = Double(String(m.output.7!).replacing(",", with: ".")) else { return nil }
      size = n
    }
    let value = m.output.1 == "-" ? -size : size
    return value.isFinite && abs(value) <= 1e12 ? TypedNumber(value: value + 0, unit: unit, fraction: fraction) : nil
  }

  /// Digits of other alphabets (Punjabi ੩, Hindi ३, Arabic ٣, full-width ３) as 0 to 9, so a student's own keyboard
  /// is read; superscripts and fractions like ½ stay as they are.
  static func western(_ typed: String) -> String {
    guard typed.unicodeScalars.contains(where: { !$0.isASCII }) else { return typed }
    var out = String.UnicodeScalarView()
    for scalar in typed.unicodeScalars {
      if !scalar.isASCII, scalar.properties.numericType == .decimal, let n = scalar.properties.numericValue,
        let digit = Unicode.Scalar(48 + Int(n))
      {
        out.append(digit)
      } else {
        out.append(scalar)
      }
    }
    return String(out)
  }

  /// A number with no zeros after the point, to at most `places` places.
  static func figure(_ n: Double, places: Int) -> String {
    let k = pow(10, Double(min(places, 12)))
    let r = (n * k).rounded() / k
    return r == r.rounded() && abs(r) < 1e15 ? String(Int64(r)) : String(r)
  }
}

/// A passage's questions together, in the order the first of them comes (shared/quiz-try-rules.ts, quizKeepPassages).
func keepingPassages<Q>(_ list: [Q], _ passage: (Q) -> String?) -> [Q] {
  var out: [Q] = []
  var done = Set<String>()
  for q in list {
    guard let p = passage(q) else {
      out.append(q)
      continue
    }
    if done.insert(p).inserted { out += list.filter { passage($0) == p } }
  }
  return out
}
