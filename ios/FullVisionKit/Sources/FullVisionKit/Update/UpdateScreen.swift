import SwiftUI

/// The whole screen of an app too old to work. Nothing else can be reached until it is updated.
public struct UpdateScreen: View {
  private let version: AppVersion
  @Environment(\.openURL) private var open

  public init(_ version: AppVersion) { self.version = version }

  public var body: some View {
    ContentUnavailableView {
      Label("Update FullVision", systemImage: "arrow.down.app")
    } description: {
      Text(
        "This version is too old to work. Update it in the App Store. Work you haven’t sent is safe on this device.")
    } actions: {
      if let page = version.page {
        Button("Open App Store", systemImage: "arrow.up.forward.app") { open(page) }.buttonStyle(.borderedProminent)
      }
    }
    .background(Color.page)
  }
}
