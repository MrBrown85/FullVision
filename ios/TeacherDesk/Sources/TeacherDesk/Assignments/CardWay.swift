import SwiftUI
import TeacherKit

/// The way the keyboard goes through an open card. A score, a level and an Overall Comment all go on by it.
@MainActor
struct CardWay {
  let open: Rules.OpenCard
  let id: Door.AssessmentId
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard

  private struct Stop {
    let student: Door.StudentId
    let place: CardFocus
    let isLocked: Bool
  }

  /// A score's box, or each row or line that is marked by key, in order. A student who can't be marked, as one Excused,
  /// has none, but for the place it is at.
  private func stops(with now: CardFocus? = nil) -> [Stop] {
    open.blocks.flatMap { block -> [Stop] in
      switch open.kind {
      case .levels:
        block.everyRow.flatMap { row in
          ([row.line].compactMap { $0 } + row.own).map {
            Stop(student: block.studentId, place: .row($0.studentId, row.rowId), isLocked: $0.isLocked)
          }
        }
      case .points:
        [
          Stop(
            student: block.studentId,
            place: .box(CardBox(cell: model.cell(id, block.studentId), what: .score(called: block.called))),
            isLocked: block.isLocked)
        ]
      default: [Stop(student: block.studentId, place: .row(block.studentId, nil), isLocked: block.isLocked)]
      }
    }
    .filter { !$0.isLocked || $0.place == now }
  }

  private func go(to stop: Stop) { keys.go(to: stop.place, of: stop.student, at, model) }

  /// To the next place, or the one before. Past the last, once a mark is given, what is typed is no student's.
  func step(_ by: Int, from now: CardFocus, isGiven: Bool) {
    let stops = stops(with: now)
    guard let place = stops.firstIndex(where: { $0.place == now }) else { return }
    if stops.indices.contains(place + by) { return go(to: stops[place + by]) }
    if isGiven { keys.goNowhere() }
  }

  /// From a block's Overall Comment to the next student's first place: down the card, or with one student picked to the
  /// next in the class list.
  func goOn(from block: Rules.WorkBlock) {
    let place = open.blocks.firstIndex { $0.studentId == block.studentId } ?? 0
    let later = Set(open.blocks.dropFirst(place + 1).map(\.studentId))
    if let next = stops().first(where: { later.contains($0.student) }) { return go(to: next) }
    let first = stops().first
    guard model.student != nil, model.step(1) else { return keys.goNowhere() }
    model.carried = first.map { CardPlace(id: id, at: $0.place) }
    keys.leave()
  }
}
