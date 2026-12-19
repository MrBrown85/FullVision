import Foundation

/// Assignments in headed groups (Colin, Dec 19): To Do from the most urgent down, with Handed In folded last; Coming Up
/// by week. Nothing is hidden behind a filter, so a student never misses work by leaving one on.
enum AssignmentGroup: Hashable {
  case revise, missing, notIn, today, noDate, handedIn, thisWeek, nextWeek, later

  var title: String {
    switch self {
    case .revise: "Revise"
    case .missing: "Missing"
    case .notIn: "Not Handed In Yet"
    case .today: "Due Today"
    case .noDate: "No Due Date"
    case .handedIn: "Handed In"
    case .thisWeek: "This Week"
    case .nextWeek: "Next Week"
    case .later: "Later"
    }
  }

  /// Handed In opens when the student asks: it waits on the teacher, with nothing to do.
  var folds: Bool { self == .handedIn }
}

struct PieceGroup: Identifiable {
  let kind: AssignmentGroup
  let pieces: [Piece]
  var id: AssignmentGroup { kind }
}

extension ClassPage {
  /// `waiting`: a quiz sent and not back, which waits on the teacher as handed-in work does. Each group keeps the
  /// list's own order: soonest first.
  func groups(comingUp: Bool, waiting: (Piece) -> Bool = { _ in false }) -> [PieceGroup] {
    let order: [AssignmentGroup] =
      comingUp ? [.thisWeek, .nextWeek, .later, .handedIn] : [.revise, .missing, .notIn, .today, .noDate, .handedIn]
    let pieces = comingUp ? self.comingUp : toDo
    let grouped = Dictionary(grouping: pieces) { self.group(of: $0, waiting: waiting($0)) }
    return order.compactMap { kind in grouped[kind].map { PieceGroup(kind: kind, pieces: $0) } }
  }

  /// The group a piece goes in.
  func group(of piece: Piece, waiting: Bool = false) -> AssignmentGroup {
    if piece.stand == .revise { return .revise }
    if piece.isMissing { return .missing }
    if piece.stand == .handedIn || waiting { return .handedIn }
    guard let due = piece.due else { return .noDate }
    if due < today { return .notIn }
    if due == today { return .today }
    let calendar = Calendar.current
    guard let week = calendar.dateInterval(of: .weekOfYear, for: today.date) else { return .later }
    if due.date < week.end { return .thisWeek }
    return due.date < week.end.addingTimeInterval(7 * 86_400) ? .nextWeek : .later
  }

  /// To Do's count turns red when the teacher marked anything Missing.
  var hasMissing: Bool { toDo.contains(where: \.isMissing) }

  /// Every piece on Assignments whose title or unit has the words, soonest first.
  func found(_ words: String) -> [Piece] {
    let words = words.trimmingCharacters(in: .whitespaces)
    guard !words.isEmpty else { return [] }
    return (toDo + comingUp).filter {
      $0.title.localizedStandardContains(words) || ($0.assessment.module_name ?? "").localizedStandardContains(words)
    }
  }
}
