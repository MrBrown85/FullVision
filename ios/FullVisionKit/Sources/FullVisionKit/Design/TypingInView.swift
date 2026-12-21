import UIKit

/// Keeps the box being typed in above the keyboard, in both apps. SwiftUI scrolls a page only to the line with the
/// cursor, and not at all for a text box that scrolls inside itself (TextEditor): a student's answer box could open
/// wholly behind the keyboard (Colin, Dec 20 2026). Whenever the keyboard moves, a box takes the cursor or its words
/// change, the page around the box scrolls just enough to show all of it, with room above the keyboard.
@MainActor
public enum TypingInView {
  /// Room between the box and the keyboard: the box's outline (Field) and a little more.
  nonisolated static let room: CGFloat = 28
  private static var keyboard: CGRect?
  private static var watching: [NSObjectProtocol] = []

  /// Called once, as the app starts.
  public static func start() {
    guard watching.isEmpty else { return }
    let center = NotificationCenter.default
    let moved: [Notification.Name] = [
      UIResponder.keyboardWillChangeFrameNotification, UIResponder.keyboardDidShowNotification,
    ]
    let typing: [Notification.Name] = [
      UITextField.textDidBeginEditingNotification, UITextView.textDidBeginEditingNotification,
      UITextField.textDidChangeNotification, UITextView.textDidChangeNotification,
    ]
    for name in moved {
      watching.append(
        center.addObserver(forName: name, object: nil, queue: .main) { note in
          let end = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
          let duration = note.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0
          MainActor.assumeIsolated {
            keyboard = end
            show(over: duration)
          }
        })
    }
    for name in typing {
      watching.append(
        center.addObserver(forName: name, object: nil, queue: .main) { _ in
          // After SwiftUI has laid the box out at its new height.
          Task { @MainActor in show(over: 0.25) }
        })
    }
    watching.append(
      center.addObserver(forName: UIResponder.keyboardDidHideNotification, object: nil, queue: .main) { _ in
        MainActor.assumeIsolated { keyboard = nil }
      })
  }

  /// Scrolls the page holding the box being typed in, if any of the box is hidden.
  static func show(over duration: Double) {
    guard let keyboard, let box = UIResponder.typing, let page = page(around: box), let window = page.window else {
      return
    }
    let top = page.convert(window.convert(keyboard.origin, from: nil), from: window).y
    let to = offset(
      showing: page.convert(box.bounds, from: box), in: page.bounds, insets: page.adjustedContentInset,
      keyboardTop: top, content: page.contentSize.height)
    guard let to, abs(to - page.contentOffset.y) > 0.5 else { return }
    UIView.animate(withDuration: max(duration, 0.2), delay: 0, options: [.beginFromCurrentState, .curveEaseOut]) {
      page.contentOffset.y = to
    }
  }

  /// Where the page must scroll so that `box` (in the page's own space) shows whole between the top bars and the
  /// keyboard; nil when it already does. A box taller than that room shows its top.
  nonisolated static func offset(
    showing box: CGRect, in visible: CGRect, insets: UIEdgeInsets, keyboardTop: CGFloat, content: CGFloat
  ) -> CGFloat? {
    let top = visible.minY + insets.top
    let bottom = min(visible.maxY - insets.bottom, keyboardTop)
    let want = box.insetBy(dx: 0, dy: -room)
    var by: CGFloat = 0
    if want.maxY > bottom {
      by = min(want.maxY - bottom, want.minY - top)
    } else if want.minY < top {
      by = want.minY - top
    }
    guard by != 0 else { return nil }
    let lowest = -insets.top
    let highest = max(lowest, content - visible.height + insets.bottom + max(0, visible.maxY - keyboardTop))
    return min(max(visible.minY + by, lowest), highest)
  }

  /// The page that scrolls up and down around `box`: not the box itself, which may scroll inside, nor a row that
  /// scrolls sideways.
  private static func page(around box: UIView) -> UIScrollView? {
    var at = box.superview
    while let view = at {
      if let page = view as? UIScrollView, page.isScrollEnabled,
        page.alwaysBounceVertical
          || page.contentSize.height > page.bounds.height - page.adjustedContentInset.top
            - page.adjustedContentInset.bottom
      {
        return page
      }
      at = view.superview
    }
    return nil
  }
}

extension UIResponder {
  @MainActor private static var found: UIResponder?

  /// The text box that has the cursor.
  @MainActor static var typing: UIView? {
    found = nil
    UIApplication.shared.sendAction(#selector(foundIt), to: nil, from: nil, for: nil)
    defer { found = nil }
    return found as? UIView
  }

  @objc private func foundIt() { UIResponder.found = self }
}
