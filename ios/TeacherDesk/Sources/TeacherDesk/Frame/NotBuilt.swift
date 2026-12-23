import SwiftUI

/// Where a page will be. Until then it opens in today's FullVision, at the same class.
struct NotBuilt: View {
  let name: String
  let url: URL

  var body: some View {
    ContentUnavailableView {
      Text(name)
    } description: {
      Text("This page isn’t in the new FullVision yet.")
    } actions: {
      Link("Open It in Today’s FullVision", destination: url)
    }
    .safeAreaInset(edge: .top, spacing: 0) { OfflineLine() }
  }
}
