#if os(macOS)
import AppKit

/// A card about what the pointer rests on, or what a key goes to: one at a time, in a window of its own. What it says and
/// where it goes are handed in. A menu, Escape, or the pointer leaving puts it away.
@MainActor
class HoverCard<On: Equatable, Said> {
  /// How long the pointer rests on something first, so moving across doesn't flash cards.
  var pause: Duration
  private(set) var shown: Said?
  private(set) var resting: On?
  private var waiting: Task<Void, Never>?
  private let panel = CardPanel()
  private let says: @MainActor (On) async -> Said?
  private let draw: (On, Said, CardPanel) -> Void

  init(
    after pause: Duration = .milliseconds(400), says: @escaping @MainActor (On) async -> Said?,
    draw: @escaping (On, Said, CardPanel) -> Void
  ) {
    (self.pause, self.says, self.draw) = (pause, says, draw)
  }

  /// The pointer is on this, or on nothing.
  func rest(on thing: On?) {
    guard thing != resting else { return }
    close()
    resting = thing
    if let thing { open(thing, after: pause) }
  }

  /// Opens the card on this. One that is up stays until the new one is ready.
  func open(_ thing: On, after pause: Duration = .zero) {
    waiting?.cancel()
    waiting = Task { [weak self] in
      try? await Task.sleep(for: pause)
      guard !Task.isCancelled, let said = await self?.says(thing), !Task.isCancelled else { return }
      self?.show(said, on: thing)
    }
  }

  func show(_ said: Said, on thing: On) {
    shown = said
    draw(thing, said, panel)
  }

  /// Puts it away. The pointer has to leave what it is on before it opens there again.
  func close() {
    waiting?.cancel()
    shown = nil
    panel.hide()
  }
}
#endif
