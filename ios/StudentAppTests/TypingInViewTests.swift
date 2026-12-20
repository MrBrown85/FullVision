import FullVisionKit
import Testing
import UIKit

/// A box that has the cursor, low on a long page, when the keyboard comes up over it: the page scrolls until all of
/// the box shows above the keyboard (Reflect on Feedback's answer box opened wholly behind it, Dec 20 2026).
@MainActor @Suite struct TypingInViewTests {
  /// Takes the cursor without bringing up a real keyboard, so only the one this test describes is there.
  private final class Box: UIView {
    override var canBecomeFirstResponder: Bool { true }
  }

  @Test func aBoxBehindTheKeyboardScrollsAboveIt() async throws {
    let scene = try #require(UIApplication.shared.connectedScenes.first as? UIWindowScene)
    let window = UIWindow(windowScene: scene)
    window.frame = CGRect(x: 0, y: 0, width: 400, height: 800)
    let page = UIScrollView(frame: window.bounds)
    page.contentSize = CGSize(width: 400, height: 1400)
    let box = Box(frame: CGRect(x: 16, y: 700, width: 368, height: 150))
    page.addSubview(box)
    window.addSubview(page)
    window.makeKeyAndVisible()
    defer { window.isHidden = true }
    #expect(box.becomeFirstResponder())
    defer { box.resignFirstResponder() }

    TypingInView.start()
    let keyboard = CGRect(x: 0, y: 450, width: 400, height: 350)
    NotificationCenter.default.post(
      name: UIResponder.keyboardDidShowNotification, object: nil,
      userInfo: [UIResponder.keyboardFrameEndUserInfoKey: NSValue(cgRect: keyboard)])
    try await Task.sleep(for: .milliseconds(300))

    let shown = box.frame.offsetBy(dx: 0, dy: -page.contentOffset.y)
    #expect(shown.maxY <= keyboard.minY - 12, "the box's bottom is above the keyboard, with room")
    #expect(shown.minY >= 0, "and its top is still on screen")
  }
}
