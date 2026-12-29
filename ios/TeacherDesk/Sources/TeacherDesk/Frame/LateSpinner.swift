import SwiftUI

/// A spinner shows once there has been something to wait for, as on the web (app/Opening.module.css): one that came and
/// went with a page that opens at once would only flash. A bar that fills shows from the start.
struct LateSpinner: ProgressViewStyle {
  func makeBody(configuration: Configuration) -> some View { Late(configuration: configuration) }

  private struct Late: View {
    let configuration: Configuration
    @State private var isShown = false

    var body: some View {
      ProgressView(configuration)
        .opacity(isShown || configuration.fractionCompleted != nil ? 1 : 0)
        .task {
          guard (try? await Task.sleep(for: .milliseconds(400))) != nil else { return }
          withAnimation(.easeOut(duration: 0.2)) { isShown = true }
        }
    }
  }
}
