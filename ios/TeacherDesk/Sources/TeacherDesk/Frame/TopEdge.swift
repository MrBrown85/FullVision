import SwiftUI

/// The white of the top bar and the line under it, over a page that scrolls right up to it. What scrolls stops here
/// instead of showing through behind the tabs.
struct TopEdge: View {
  var body: some View {
    Look.dividerSubtle.frame(height: 1).frame(maxWidth: .infinity)
      .background(Look.surface, ignoresSafeAreaEdges: .top)
      .zIndex(1)
      .accessibilityHidden(true)
  }
}
