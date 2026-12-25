/// Bulk Edit's rows come first with their words, ticks and dates, and take their menus and boxes a row at a time right
/// behind. All made at once, a screenful held the app still for half a second after the press (Dec 25 2026).
@MainActor
final class BulkTurns {
  private var waiting: [CheckedContinuation<Void, Never>] = []
  private var isGoing = false

  /// Comes back when it is this row's turn. Rows go in the order they asked, and the page is drawn between two.
  func mine() async {
    await withCheckedContinuation {
      waiting.append($0)
      go()
    }
  }

  private func go() {
    guard !isGoing else { return }
    isGoing = true
    Task {
      while !waiting.isEmpty {
        try? await Task.sleep(for: .milliseconds(8))
        waiting.removeFirst().resume()
      }
      isGoing = false
    }
  }
}
