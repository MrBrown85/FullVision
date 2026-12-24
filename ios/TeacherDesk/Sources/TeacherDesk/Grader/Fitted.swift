import Foundation

extension String {
  /// These words, as a box that holds so many letters takes them: what is typed or pasted past that doesn't go in, and
  /// what was in the box already stays. One that is longer already can still be made shorter.
  func fitted(in longest: Int, over was: String) -> String {
    guard utf16.count > longest, utf16.count > was.utf16.count else { return self }
    let (new, old) = (Array(self), Array(was))
    let shared = min(new.count, old.count)
    let head = (0..<shared).first { new[$0] != old[$0] } ?? shared
    let tail = (0..<shared - head).first { new[new.count - 1 - $0] != old[old.count - 1 - $0] } ?? shared - head
    let (start, end) = (String(new[..<head]), String(new[(new.count - tail)...]))
    var room = longest - start.utf16.count - end.utf16.count
    let added = new[head..<(new.count - tail)].prefix {
      room -= $0.utf16.count
      return room >= 0
    }
    // Typed over a choice of words with no room for any: they stay.
    return added.isEmpty ? was : start + String(added) + end
  }
}

extension Grader.Box {
  /// The most letters it holds: a criterion's as many as a kept comment (data-api/keptComments.ts, LONGEST_KEPT), and the
  /// others as many as is saved of them. Nil for one with no end.
  private var longest: Int? {
    switch self {
    case .row: 500
    case .reportNote: 300
    case .answer: 2000
    case .score, .comment, .number: nil
    }
  }

  /// What it takes of what is typed. The Note for the Report is one line.
  func takes(_ text: String, over was: String) -> String {
    let words = self == .reportNote ? text.components(separatedBy: .newlines).joined(separator: " ") : text
    return longest.map { words.fitted(in: $0, over: was) } ?? words
  }
}
