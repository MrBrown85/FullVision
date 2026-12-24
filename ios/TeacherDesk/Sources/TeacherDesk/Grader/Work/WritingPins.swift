import Foundation
import Observation
import TeacherKit

/// The comments pinned to one writing, as they are shown. Each press is the page rules' (features/grader/model/pinSession.ts),
/// which keep one half written while another student is open.
@MainActor @Observable
final class WritingPins {
  private(set) var shown: Rules.PinsShown?
  /// The words a press would pin to, or those selected.
  var picked: Rules.Passage?
  @ObservationIgnored private var reading = ReadOrder()
  private let grader: Grader
  let cell: Door.Cell
  let id: Door.HandInId
  private var rules: Rules { grader.rules }

  init(_ grader: Grader, _ cell: Door.Cell, _ id: Door.HandInId) {
    (self.grader, self.cell, self.id) = (grader, cell, id)
  }

  var cards: [Rules.PinCard] { shown?.cards ?? [] }
  var isWriting: Bool { shown?.writing != nil }

  func open() async {
    guard (try? await rules.pinsOpened(cell, id: id)) == true else { return }
    await read()
  }

  func read() async {
    let read = reading.start()
    guard let now = try? await rules.pinsShown(cell, id: id), reading.take(read), shown != now else { return }
    shown = now
  }

  /// Does it, shows it, and shows what the server made of it.
  private func change(_ does: @escaping (Rules, Door.HandInId) async throws -> Void) {
    Task {
      try? await does(rules, id)
      await read()
      try? await rules.pinsSaved()
      await read()
    }
  }

  private static func newId() -> Door.PinId { Door.PinId(rawValue: UUID().uuidString.lowercased()) }

  /// A new one on these words.
  func begin(_ at: Rules.Passage) {
    (picked, grader.work.look.isPicking) = (nil, false)
    change { try await $0.pinBegun($1, start: at.start, end: at.end, newId: Self.newId()) }
  }
  func pinSelected(from: Int, to: Int) {
    Task {
      let picked = try? await rules.wordsPicked(id, from: Double(from), to: Double(to))
      if let at = picked ?? nil { begin(at) }
    }
  }
  /// The sentence under the pointer lights, and a press pins to it.
  func point(at place: Int?) {
    Task {
      var now: Rules.Passage?
      if let place { now = (try? await rules.sentencePicked(id, at: Double(place))) ?? nil }
      if picked != now { picked = now }
    }
  }

  func type(_ text: String) {
    Task { try? await rules.pinTyped(id, text: text) }
  }
  func keep(_ text: String) {
    change {
      try await $0.pinTyped($1, text: text)
      try await $0.pinKept($1, newId: Self.newId())
    }
  }
  func drop() { change { try await $0.pinDropped($1) } }
  func press(_ pin: Door.PinId) { change { try await $0.pinPressed($1, pinId: pin) } }
  func edit(_ pin: Door.PinId) { change { try await $0.pinEdited($1, pinId: pin) } }
  func remove(_ pin: Door.PinId) { change { try await $0.pinRemoved($1, pinId: pin) } }

  func bank(_ card: Rules.PinCard) {
    Task {
      grader.tell((try? await rules.pinBanked(cell, text: card.text)) ?? nil)
      await read()
    }
  }
  func bank() async -> [Rules.BankOffer] { (try? await rules.wholeBank(cell)) ?? [] }
  /// How far down each card goes: level with its words, and under the one over it.
  func tops(_ cards: [Rules.CardAt]) async -> [Double] { (try? await rules.cardTops(cards)) ?? [] }
}
