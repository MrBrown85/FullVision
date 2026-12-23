import SwiftUI

/// A box that stops where the server stops: at `most` characters as the server counts them (String.fitting). What is
/// typed past it never shows, so nothing on screen is cut without the student seeing. A text box does not redraw when
/// its own binding cuts what was typed, so the box holds the typing here and the cut happens just after.
struct Fitting<Box: View>: View {
  let most: Int
  @Binding var text: String
  @ViewBuilder var box: (Binding<String>) -> Box
  @State private var typed: String?

  var body: some View {
    box(
      Binding {
        typed ?? text
      } set: {
        typed = $0
      }
    )
    .onChange(of: typed) { _, now in
      guard let now else { return }
      let fit = now.fitting(most)
      if fit != now { typed = fit } else if fit != text { text = fit }
    }
    // Changed from elsewhere (an answer restored, a starter added): the box shows it.
    .onChange(of: text) { _, now in if now != typed { typed = nil } }
  }
}
