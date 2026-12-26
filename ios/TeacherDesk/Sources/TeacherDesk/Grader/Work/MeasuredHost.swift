import AppKit
import SwiftUI

/// SwiftUI among the pages, as tall as it likes: it says when that changes.
final class MeasuredHost: NSView {
  private(set) var wide: CGFloat = 0
  private(set) var tall: CGFloat = 0
  private let changed: () -> Void
  private var host: NSHostingView<AnyView>?

  init(_ changed: @escaping () -> Void) {
    self.changed = changed
    super.init(frame: .zero)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  override var isFlipped: Bool { true }

  /// What sets its own width can be measured in any room. The rest is as wide as it is given.
  func show(_ view: some View) {
    let measured = AnyView(
      view
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGSize.self) {
          $0.size
        } action: { [weak self] in
          self?.measure($0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .deskLook())
    if let host {
      host.rootView = measured
    } else {
      let made = NSHostingView(rootView: measured)
      made.sizingOptions = []
      made.frame = bounds
      made.autoresizingMask = [.width, .height]
      addSubview(made)
      host = made
    }
  }

  private func measure(_ size: CGSize) {
    guard abs(size.width - wide) > 0.5 || abs(size.height - tall) > 0.5 else { return }
    (wide, tall) = (size.width, size.height)
    // Not while SwiftUI is laying it out.
    DispatchQueue.main.async { [changed] in changed() }
  }

  override func hitTest(_ point: NSPoint) -> NSView? {
    let here = convert(point, from: superview)
    // Its room can be larger than what is in it for a moment.
    return here.x <= wide && here.y <= tall ? super.hitTest(point) : nil
  }
}
