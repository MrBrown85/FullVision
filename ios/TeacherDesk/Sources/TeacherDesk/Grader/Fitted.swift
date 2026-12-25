import AppKit
import SwiftUI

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

extension NSTextView {
  /// Takes out what didn't fit in the box, which SwiftUI leaves on screen: what the box holds hasn't changed.
  func keepOnly(_ fitted: String) {
    let (now, then) = (Array(string.utf16), Array(fitted.utf16))
    guard now != then else { return }
    let shared = min(now.count, then.count)
    let head = (0..<shared).first { now[$0] != then[$0] } ?? shared
    let tail = (0..<shared - head).first { now[now.count - 1 - $0] != then[then.count - 1 - $0] } ?? shared - head
    let back = String(decoding: then[head..<(then.count - tail)], as: UTF16.self)
    insertText(back, replacementRange: NSRange(location: head, length: now.count - tail - head))
  }
}

extension View {
  /// In a box Return keeps, Shift and Return start a line.
  func startsALine() -> some View {
    onKeyPress(keys: [.return], phases: .down) { press in
      guard press.modifiers.contains(.shift), let box = NSApp.currentEvent?.window?.firstResponder as? NSTextView else {
        return .ignored
      }
      box.insertNewlineIgnoringFieldEditor(nil)
      return .handled
    }
  }
}

extension Grader {
  /// What a box takes of what is typed in it, which is then all it shows.
  func fitted(_ words: String, from typed: String) -> String {
    if words != typed, let box = keys?.window?.firstResponder as? NSTextView, let field = box.delegate {
      DispatchQueue.main.async { [weak box] in
        // Another box has the same editor once it has the keyboard.
        if box?.delegate === field { box?.keepOnly(words) }
      }
    }
    return words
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
