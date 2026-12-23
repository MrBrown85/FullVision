#if !os(macOS)
import SwiftUI

/// The large screens on an iPad.
public struct PadWindow: View {
  @Environment(\.scenePhase) private var scenePhase
  private let desk: Desk

  public init(desk: Desk) { self.desk = desk }

  public var body: some View {
    DeskWindow(desk: desk)
      .onChange(of: scenePhase) { _, now in
        if now == .background { desk.wentAway() }
      }
  }
}

extension Desk {
  /// The app has gone to the background, where the iPad may close it: the place to save a score still in its box.
  /// Nothing can be typed yet.
  func wentAway() {}
}
#endif
