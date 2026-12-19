import StudentAPI
import SwiftUI

extension Recording {
  /// The student's own Write It Here writing for this piece, to read from while recording; nil when there is none.
  func script() async -> String? {
    guard let me = session.signedIn, let reply = try? await session.server.writing(piece, me) else { return nil }
    let words = (reply.draft?.body ?? reply.sent.first?.body)?.words ?? ""
    return words.isEmpty ? nil : words
  }
}

/// Show My Script while recording (s/rec-script.ts): the student's writing in a card, the line being read in a band
/// across its middle. Smaller and Larger change its size; Scroll by Itself moves it at Slow, Medium or Fast while the
/// recording runs, and the student's own scrolling takes over from where it is.
struct ScriptView: View {
  let words: String
  let running: Bool
  @AppStorage("scriptSize") private var size = 20.0
  @AppStorage("scriptSpeed") private var speed = 0
  @State private var offset: CGFloat = 0
  @State private var position = ScrollPosition(edge: .top)
  @State private var touching = false

  /// Points a second at 20-point type, as the web page has them.
  private static let speeds: [(name: String, points: CGFloat)] = [
    ("Off", 0), ("Slow", 14), ("Medium", 28), ("Fast", 48),
  ]

  var body: some View {
    VStack(spacing: 8) {
      ScrollView {
        Text(words)
          .font(.system(size: size))
          .lineSpacing(size * 0.4)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.vertical, 80)
          .padding(.horizontal, 16)
          .textSelection(.disabled)
      }
      .scrollPosition($position)
      .onScrollGeometryChange(for: CGFloat.self) {
        $0.contentOffset.y
      } action: { _, now in
        offset = now
      }
      .onScrollPhaseChange { _, phase in touching = phase == .interacting }
      .background(Color(uiColor: .secondarySystemBackground), in: .rect(cornerRadius: 12))
      .overlay {
        Rectangle().fill(Color.action.opacity(0.08)).frame(height: size * 1.6).allowsHitTesting(false)
      }
      .accessibilityLabel("Your Script")
      HStack {
        Button("Smaller", systemImage: "textformat.size.smaller") { size = max(16, size - 2) }
          .disabled(size <= 16)
        Button("Larger", systemImage: "textformat.size.larger") { size = min(32, size + 2) }
          .disabled(size >= 32)
        Spacer()
        Picker("Scroll by Itself", selection: $speed) {
          ForEach(Self.speeds.indices, id: \.self) { Text(Self.speeds[$0].name).tag($0) }
        }
        .pickerStyle(.menu)
      }
      .labelStyle(.iconOnly)
      .buttonStyle(.bordered)
    }
    .task(id: running && speed > 0) {
      guard running, speed > 0 else { return }
      let step: Duration = .milliseconds(50)
      while !Task.isCancelled {
        try? await Task.sleep(for: step)
        if touching { continue }
        let points = Self.speeds[speed].points * CGFloat(size / 20) * 0.05
        position.scrollTo(y: offset + points)
      }
    }
  }
}
