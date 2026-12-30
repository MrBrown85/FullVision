import SwiftUI

/// A box that stops where the server stops: at `most` characters as the server counts them (String.fitting). What is
/// typed past it never shows, so nothing on screen is cut without the student seeing. A text box does not redraw when
/// its own binding cuts what was typed, so the box holds the typing here and is cut just after. What is kept never
/// waits for that: each letter is kept as it is typed, or a busy phone would lose the last of them.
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
        let fit = $0.fitting(most)
        if fit != text { text = fit }
      }
    )
    .onChange(of: typed) {
      if let now = typed, now.fitting(most) != now { typed = now.fitting(most) }
    }
    // Changed from elsewhere (an answer restored, a starter added): the box shows it.
    .onChange(of: text) { if let now = typed, now.fitting(most) != text { typed = nil } }
  }
}
