import Foundation
import FullVisionKit

/// Where work on Assignments stands, as the band across the top of its card says it (s/page-view.ts, statusOf).
/// Missing is the teacher's word: a date that has passed never turns a card red.
struct Standing: Equatable {
  enum Kind { case missing, past, waiting, soon, later, closed, revise, handedIn }
  let kind: Kind
  let word: String
  let when: String

  /// `due`: a quiz written later is dated by the day it is written. `sent`: a quiz sent and not back.
  init?(_ piece: Piece, today: Day, due: Day? = nil, sent: Bool = false) {
    let due = due ?? piece.due
    let days = due.map { $0.days(from: today) }
    let past = (days ?? 0) < 0
    if piece.isMissing {
      (kind, word) = (.missing, "Missing")
      when = due.map { (past ? "Was due " : "Due ") + $0.short } ?? ""
      return
    }
    if piece.stand == .handedIn {
      (kind, word, when) = (.handedIn, "Handed In", piece.sentAt)
      return
    }
    if piece.stand == .revise {
      (kind, when) = (.revise, "")
      word = Day(piece.revision?.revise_by).map { "Revise by " + $0.withWeekday } ?? "Needs Revision"
      return
    }
    if piece.isClosed {
      (kind, word) = (.closed, piece.closedWords)
      when = due.map { (past ? "Was due " : "Due ") + $0.short } ?? ""
      return
    }
    guard let due, let days else { return nil }
    switch days {
    case ..<0: (kind, word) = sent ? (.waiting, "Not Assessed Yet") : (.past, "Not Handed In Yet")
    case 0: (kind, word) = (.soon, "Due Today")
    case 1: (kind, word) = (.soon, "Due Tomorrow")
    default: (kind, word) = (.later, "In \(days) Days")
    }
    when = past ? "Was due " + due.short : due.withWeekday
  }
}
