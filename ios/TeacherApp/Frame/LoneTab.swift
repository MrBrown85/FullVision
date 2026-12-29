import SwiftUI
import UIKit

/// Where the tab on screen is while scrolling has shrunk the tabs to it, or nil while all of them show. iOS tells only
/// a view inside its own box by the tabs, so this looks at the bar: it holds the wide row of tabs and the round one,
/// and hides whichever is not in use. Were that to change, it would only ever say nil.
struct LoneTab: UIViewRepresentable {
  let moved: (CGRect?) -> Void

  func makeUIView(context: Context) -> Listener { Listener(moved) }
  func updateUIView(_ view: Listener, context: Context) {}

  final class Listener: UIView {
    private let moved: (CGRect?) -> Void
    private var watching: [NSKeyValueObservation] = []

    init(_ moved: @escaping (CGRect?) -> Void) {
      self.moved = moved
      super.init(frame: .zero)
      isUserInteractionEnabled = false
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    override func didMoveToWindow() {
      super.didMoveToWindow()
      watching = []
      guard window != nil,
        let tabs = sequence(first: self as UIResponder, next: \.next).lazy
          .compactMap({ ($0 as? UIViewController)?.tabBarController?.tabBar }).first,
        let round = tabs.subviews.first(where: { $0.bounds.width == $0.bounds.height && $0.bounds.width > 0 }),
        let row = tabs.subviews.first(where: { $0.bounds.width > round.bounds.width * 2 })
      else { return }
      let look: @MainActor @Sendable () -> Void = { [weak self, weak round] in
        guard let round else { return }
        self?.moved(round.isHidden ? nil : round.convert(round.bounds, to: nil))
      }
      // The round one shows as the tabs begin to shrink, and is hidden only once they have all grown back. What marks
      // the tab on screen, in the row, begins to grow with them.
      let small = round.bounds.size
      watching =
        [round.layer.observe(\.isHidden) { _, _ in Task { @MainActor in look() } }]
        + row.subviews.map { part in
          part.layer.observe(\.bounds, options: [.old, .new]) { [weak self] _, change in
            guard change.oldValue?.size == small, change.newValue?.size != small else { return }
            Task { @MainActor in self?.moved(nil) }
          }
        }
      Task { @MainActor in look() }
    }
  }
}
