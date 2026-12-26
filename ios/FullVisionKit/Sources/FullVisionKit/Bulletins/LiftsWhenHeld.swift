import SwiftUI

/// What holding a photo, a link or a piece of work in a bulletin does. Each keeps a press on it from the bubble.
struct BulletinHold {
  let lift: () -> Void
  let isHeld: (Bool) -> Void
}

extension EnvironmentValues {
  @Entry var bulletinHold: BulletinHold?
}

/// Something to press in a bulletin: a tap opens it, and holding it lifts the bulletin, as in Messages.
public struct LiftsWhenHeld: PrimitiveButtonStyle {
  public func makeBody(configuration: Configuration) -> some View { Pressed(configuration: configuration) }

  private struct Pressed: View {
    let configuration: Configuration
    @Environment(\.bulletinHold) private var hold

    var body: some View {
      let label = configuration.label.contentShape(.rect).onTapGesture { configuration.trigger() }
      if let hold {
        label.onLongPressGesture(minimumDuration: 0.35, perform: hold.lift, onPressingChanged: hold.isHeld)
      } else {
        label
      }
    }
  }
}

extension PrimitiveButtonStyle where Self == LiftsWhenHeld {
  public static var liftsWhenHeld: LiftsWhenHeld { LiftsWhenHeld() }
}
