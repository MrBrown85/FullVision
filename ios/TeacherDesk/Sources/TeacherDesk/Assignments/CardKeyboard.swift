import SwiftUI
import TeacherKit

/// What an open card scrolls to: a whole student, or one row or box of theirs. A student can be in two open cards.
enum CardScroll: Hashable {
  case student(_ card: String, Door.StudentId)
  case place(_ card: String, CardFocus)
}

extension Rules.WorkBlock {
  /// By this a card's list can scroll to a student it has not drawn.
  subscript(in card: String) -> CardScroll { .student(card, studentId) }
}

/// Moves the keyboard down an open card. A card draws only the students near the window, and SwiftUI can't give the
/// keyboard to one that isn't drawn: it stayed on the last that was, and took every level meant for those below.
@MainActor
final class CardKeyboard {
  let card: String
  /// Where it is going, until it is there. A level pressed meanwhile is that student's.
  private(set) var next: CardFocus?
  fileprivate var drawn: Set<CardFocus> = []

  init(card: String) { self.card = card }

  func go(
    to place: CardFocus, of student: Door.StudentId, _ at: FocusState<CardFocus?>.Binding, _ model: AssignmentsModel
  ) {
    next = place
    if drawn.contains(place) { at.wrappedValue = place } else { model.follow(.student(card, student)) }
  }

  /// It is there. The page keeps it whole in view, unless the pointer pressed it: that must not move under it.
  func came(to place: CardFocus, _ model: AssignmentsModel) {
    next = nil
    if ![.leftMouseDown, .leftMouseUp].contains(NSApp.currentEvent?.type) { model.follow(.place(card, place)) }
  }
}

/// A row or box of an open card that the keyboard can be in.
struct TakesKeyboard: ViewModifier {
  let place: CardFocus
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard

  func body(content: Content) -> some View {
    content
      .focused(at, equals: place)
      // With a little of what is next, so that is drawn before it is gone to.
      .background { Color.clear.padding(-Look.space6).id(CardScroll.place(keys.card, place)) }
      .onAppear {
        keys.drawn.insert(place)
        if keys.next == place { at.wrappedValue = place }
      }
      .onDisappear { keys.drawn.remove(place) }
  }
}
