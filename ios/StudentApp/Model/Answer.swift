import Foundation
import StudentAPI

/// What a student gave one question, as the screen holds it. `Question.clean` makes it what the question takes.
enum Answer: Codable, Equatable {
  /// text, goal_status, core_pick, and a date as "2026-12-18".
  case text(String)
  /// short_set, one for each box.
  case boxes([String])
  /// The choices picked, and what was typed for Other: nil while Other is off.
  case choice([String], other: String?)
  case rating(Int)
  /// Every choice, in the student's order.
  case ranking([String])
  /// A likert's statement, and the column chosen for it.
  case likert([String: String])
  /// scale4: by Core Competency, or under "" when the question names none.
  case scale([String: Int], why: [String: String])
}

extension Question {
  var isSection: Bool { kind == "section" }
  var isRequired: Bool { options?.required == true }
  var isPrivate: Bool { teacher_only == true }
  var subtitle: String { options?.subtitle?.trimmed ?? "" }
  var choices: [String] { (options?.choices ?? []).filter { !$0.trimmed.isEmpty } }
  var statements: [String] { (options?.statements ?? []).filter { !$0.trimmed.isEmpty } }
  var takesOne: Bool { options?.multiple == false || options?.dropdown == true }
  var ratings: Int { options?.levels.flatMap { (2...10).contains($0) ? $0 : nil } ?? 5 }
  var boxes: [String] { options?.labels.flatMap { $0.isEmpty ? nil : $0 } ?? [""] }
  var steps: [String] {
    options?.steps.flatMap { $0.count == 4 ? $0 : nil } ?? ["Beginning", "Growing", "Confident", "Leading"]
  }
  /// The Core Competencies a scale asks about, or one scale with no name.
  var cores: [String] { core_ids.flatMap { $0.isEmpty ? nil : $0 } ?? [""] }

  /// Only what the question takes now, as the server checks it, or nil for no answer. A draft kept before the teacher
  /// changed a choice loses the old one here, so what is shown, counted and sent agree (s/question-kinds.ts).
  func clean(_ answer: Answer?) -> Answer? {
    switch (kind, answer) {
    case ("text", .text(let text)): return text.cut(2000).map(Answer.text)
    case ("goal_status", .text(let text)): return choices.contains(text) ? .text(text) : nil
    case ("core_pick", .text(let text)):
      return (core_ids.flatMap { $0.isEmpty ? nil : $0 } ?? Core.order).contains(text) ? .text(text) : nil
    case ("date", .text(let text)): return Day(text).map { .text($0.iso) }
    case ("short_set", .boxes(let said)):
      let said = said.prefix(boxes.count).map { $0.cut(300) ?? "" }
      return said.allSatisfy(\.isEmpty) ? nil : .boxes(Array(said))
    case ("choice", .choice(let picked, let other)):
      var picked = picked.filter(choices.contains), typed = options?.other == true ? other?.cut(60) : nil
      // Typed the same as a choice, it is that choice.
      if let same = choices.first(where: { $0.trimmed.lowercased() == typed?.lowercased() }) {
        typed = nil
        if !picked.contains(same) { picked.append(same) }
      }
      if takesOne { picked = typed == nil ? Array(picked.prefix(1)) : [] }
      return picked.isEmpty && typed == nil ? nil : .choice(picked, other: typed)
    case ("rating", .rating(let number)): return (1...ratings).contains(number) ? .rating(number) : nil
    case ("ranking", .ranking(let order)): return .ranking(ranked(order))
    case ("likert", .likert(let pairs)):
      let pairs = pairs.filter { statements.contains($0) && choices.contains($1) }
      return pairs.isEmpty ? nil : .likert(pairs)
    case ("scale4", .scale(let levels, let why)):
      let levels = levels.filter { cores.contains($0) && (1...4).contains($1) }
      let why = why.filter { cores.contains($0.key) }.compactMapValues { $0.cut(1000) }
      return levels.isEmpty && why.isEmpty ? nil : .scale(levels, why: why)
    default: return nil
    }
  }

  /// What is typed, stopped where `clean` would cut it, so the box never holds words that are not sent.
  func fitted(_ answer: Answer) -> Answer {
    switch answer {
    case .text(let text): .text(text.fitting(2000))
    case .boxes(let said): .boxes(said.map { $0.fitting(300) })
    case .choice(let picked, let other): .choice(picked, other: other?.fitting(60))
    case .scale(let levels, let why): .scale(levels, why: why.mapValues { $0.fitting(1000) })
    default: answer
    }
  }

  /// Answered in full, for the count and a required question: a likert needs every statement.
  func isDone(_ answer: Answer?) -> Bool {
    guard let answer = clean(answer) else { return false }
    if case .likert(let pairs) = answer { return statements.allSatisfy { pairs[$0] != nil } }
    return true
  }

  /// The student's order, holding every choice once.
  func ranked(_ order: [String]) -> [String] {
    var all: [String] = []
    for choice in order + choices where choices.contains(choice) && !all.contains(choice) { all.append(choice) }
    return all
  }
}

/// A cleaned answer as `answer` takes it (docs/api/student-app.json, AnswersRequest).
struct SentAnswer: Encodable {
  let answer: Answer
  private enum Key: CodingKey { case level, levels, why }

  func encode(to encoder: any Encoder) throws {
    var one = encoder.singleValueContainer()
    switch answer {
    case .text(let text): try one.encode(text)
    case .boxes(let list), .ranking(let list): try one.encode(list)
    case .choice(let picked, let other): try one.encode(picked + (other.map { [$0] } ?? []))
    case .rating(let number): try one.encode(number)
    case .likert(let pairs): try one.encode(pairs)
    case .scale(let levels, let why):
      var keyed = encoder.container(keyedBy: Key.self)
      if levels.keys.contains("") || why.keys.contains("") {
        try keyed.encodeIfPresent(levels[""], forKey: .level)
        try keyed.encodeIfPresent(why[""], forKey: .why)
      } else {
        try keyed.encode(levels, forKey: .levels)
        try keyed.encode(why, forKey: .why)
      }
    }
  }
}

/// BC's Core Competencies, as the student page words them (s/questionnaire.ts).
struct Core {
  let id: String, name: String, group: String, line: String

  static let all = [
    Core(id: "COM", name: "Communicating", group: "Communication", line: "I can share my ideas and listen to others."),
    Core(
      id: "COL", name: "Collaborating", group: "Communication", line: "I can work with others toward a shared goal."),
    Core(
      id: "CT", name: "Creative Thinking", group: "Thinking", line: "I can come up with new ideas and try them out."),
    Core(
      id: "CRT", name: "Critical & Reflective Thinking", group: "Thinking",
      line: "I can ask questions, weigh evidence and think about my learning."),
    Core(
      id: "PPI", name: "Personal & Cultural Identity", group: "Personal & Social",
      line: "I know what makes me who I am and what I value."),
    Core(
      id: "PAR", name: "Personal Awareness & Responsibility", group: "Personal & Social",
      line: "I can set goals, manage my feelings and take care of myself."),
    Core(
      id: "SAR", name: "Social Awareness & Responsibility", group: "Personal & Social",
      line: "I can be kind, include others and care for my community."),
  ]
  static let order = all.map(\.id)
  static func named(_ id: String) -> Core? { all.first { $0.id == id } }
}

extension String {
  var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
  /// At most `most` characters as the server counts them: Postgres counts code points, where Swift counts what is
  /// seen, so an emoji family or a Punjabi word is many. A letter or emoji is never cut in two.
  func fitting(_ most: Int) -> String {
    guard unicodeScalars.count > most else { return self }
    var out = "", used = 0
    for letter in self {
      used += letter.unicodeScalars.count
      if used > most { break }
      out.append(letter)
    }
    return out
  }
  /// Trimmed, and no longer than the server takes; nil for nothing.
  fileprivate func cut(_ most: Int) -> String? {
    // Postgres counts code points, where Swift counts what is seen.
    let text = trimmed
    let cut =
      text.unicodeScalars.count > most
      ? String(String.UnicodeScalarView(text.unicodeScalars.prefix(most))).trimmed : text
    return cut.isEmpty ? nil : cut
  }
}
