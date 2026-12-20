import Foundation
import Observation

/// Deletes waiting out their Undo (teacher-mobile/tab-observe.ts, holdDelete): the card hides at once, and the delete
/// reaches the data layer six seconds later, or as soon as the app leaves the screen, so closing the app loses none.
/// Each keeps the class it was made in.
@MainActor @Observable
final class HeldDeletes {
  private(set) var ids: Set<String> = []
  @ObservationIgnored private var waiting: [String: () async -> Void] = [:]

  func hold(_ id: String, for time: Duration = .seconds(6), delete: @escaping () async -> Void) {
    ids.insert(id)
    waiting[id] = delete
    Task {
      try? await Task.sleep(for: time)
      await carryOut(id)
    }
  }

  func undo(_ id: String) {
    waiting[id] = nil
    ids.remove(id)
  }

  /// Carries out every delete still waiting.
  func flush() async {
    for id in waiting.keys { await carryOut(id) }
  }

  private func carryOut(_ id: String) async {
    guard let delete = waiting.removeValue(forKey: id) else { return }
    await delete()
    ids.remove(id)
  }
}
