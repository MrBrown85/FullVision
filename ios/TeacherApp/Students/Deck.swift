import CoreGraphics
import Observation
import TeacherKit

/// Which cards are out, and where each is: the student in front, the ones waiting behind, and those still flying off.
/// Nothing waits for a card to land, so a quick hand goes from student to student as fast as it swipes.
@MainActor @Observable
final class Deck {
  enum Way { case next, before }

  enum Place: Equatable {
    case front, next, after
    /// The one before, out of sight until the front card is pulled right.
    case before
    /// Flying off to `x`, in `seconds`, from where it was let go.
    case gone(x: CGFloat, seconds: Double, from: CGFloat)
  }

  struct Card: Identifiable, Equatable {
    let id: Int
    var student: Door.StudentId
    var place: Place
  }

  private(set) var cards: [Card] = []
  /// How far the front card is pulled. Read only where a card is placed, so a drag draws no card again.
  var pull: CGFloat = 0
  /// Goes up with each card turned.
  private(set) var turned = 0

  @ObservationIgnored private var order: [Door.StudentId] = []
  @ObservationIgnored private var made = 0

  var front: Door.StudentId? { cards.first { $0.place == .front }?.student }
  var canTurn: Bool { order.count > 1 }

  /// The class as it is now. The student in front stays there, and with them gone the first is.
  func hold(_ students: [Door.StudentId]) {
    guard students != order || cards.isEmpty else { return }
    order = students
    guard let first = students.first else { return cards = [] }
    if let front, students.contains(front) { lay(front) } else { deal(first) }
  }

  /// Starts afresh from this student.
  func deal(_ student: Door.StudentId) {
    pull = 0
    cards = [card(student, .front)]
    lay(student)
  }

  /// The front card flies off to `x`, and the next one, or the one before, is in front at once.
  func turn(_ way: Way, x: CGFloat, seconds: Double) {
    guard canTurn, let at = cards.firstIndex(where: { $0.place == .front }) else { return }
    let rising: Place = way == .next ? .next : .before
    guard let up = cards.firstIndex(where: { $0.place == rising }) else { return }
    cards[at].place = .gone(x: x, seconds: seconds, from: pull)
    cards[up].place = .front
    // What waited goes up a place, or down one, and the rest are laid again.
    let moved: Place = way == .next ? .after : .next
    let kept = cards.firstIndex { $0.place == moved }
    let leaving: Place = way == .next ? .before : .after
    if let kept { cards[kept].place = way == .next ? .next : .after }
    let stays = kept.map { cards[$0].id }
    cards.removeAll { $0.place == leaving && $0.id != stays }
    pull = 0
    turned += 1
    lay(cards.first { $0.place == .front }?.student)
  }

  /// This student next, whoever would have been: a name picked from All Students.
  func turn(to student: Door.StudentId, x: CGFloat, seconds: Double) {
    guard order.contains(student), student != front, let next = cards.firstIndex(where: { $0.place == .next }) else {
      return
    }
    cards[next].student = student
    turn(.next, x: x, seconds: seconds)
  }

  func clear(_ id: Int) { cards.removeAll { $0.id == id } }

  /// Puts the right student at each place behind the front one, making only the cards that are missing.
  private func lay(_ front: Door.StudentId?) {
    guard let front, let at = order.firstIndex(of: front) else { return }
    let count = order.count
    put(count > 1 ? order[(at + 1) % count] : nil, at: .next)
    put(count > 2 ? order[(at + 2) % count] : nil, at: .after)
    put(count > 1 ? order[(at + count - 1) % count] : nil, at: .before)
  }

  private func put(_ student: Door.StudentId?, at place: Place) {
    let there = cards.firstIndex { $0.place == place }
    guard let student else { return cards.removeAll { $0.place == place } }
    if let there {
      if cards[there].student != student { cards[there].student = student }
    } else {
      cards.append(card(student, place))
    }
  }

  private func card(_ student: Door.StudentId, _ place: Place) -> Card {
    made += 1
    return Card(id: made, student: student, place: place)
  }
}
