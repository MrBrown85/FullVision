import FullVisionKit
import SwiftUI

/// The foot of Observe and Bulletins, as Messages' is: Search, and beside it the button that writes a new one
/// (docs/decisions/2026-12-25-search-and-write.md). While it looks for something it rides on the keyboard, and the
/// button is the ✕ that ends the search. When scrolling shrinks the tabs to one, it moves down beside it. Drawn here
/// because iOS puts its own under the tabs.
struct SearchAndWrite: View {
  @Binding var words: String
  @Binding var isOn: Bool
  let name: String
  let write: () -> Void
  @FocusState private var typing: Bool
  /// The one tab left, and where this sits when all of them show.
  @State private var lone: CGRect?
  @State private var place = CGRect.zero
  @Environment(\.accessibilityReduceMotion) private var still

  private var beside: CGRect? { typing ? nil : lone }

  var body: some View {
    Color.clear.frame(height: 48)
      .onGeometryChange(for: CGRect.self) {
        $0.frame(in: .global)
      } action: {
        place = $0
      }
      .overlay {
        bar
          .padding(.leading, beside.map { $0.maxX + 10 - place.minX } ?? 0)
          .offset(y: beside.map { $0.midY - place.midY } ?? 0)
          .animation(still ? nil : .smooth(duration: 0.35), value: beside)
      }
      .padding(.horizontal, 20).padding(.vertical, 8)
      .background(LoneTab { lone = $0 })
      .onChange(of: typing) { if typing { isOn = true } else if words.isEmpty { isOn = false } }
      .onChange(of: isOn) { if !isOn { typing = false } }
  }

  private var bar: some View {
    GlassEffectContainer(spacing: 8) {
      HStack(spacing: 10) {
        field
        Button {
          if isOn { end() } else { write() }
        } label: {
          Image(systemName: isOn ? "xmark" : "square.and.pencil").font(.title3).foregroundStyle(Color.ink)
            .contentTransition(.symbolEffect(.replace))
            .frame(width: 48, height: 48).contentShape(.circle)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .circle)
        .accessibilityLabel(isOn ? "Close Search" : name)
      }
    }
  }

  private var field: some View {
    HStack(spacing: 8) {
      Image(systemName: "magnifyingglass").font(.body.weight(.medium)).foregroundStyle(Color.ink)
      TextField("Search", text: $words, prompt: Text("Search").foregroundStyle(Color.ink2)).focused($typing)
        .submitLabel(.search).autocorrectionDisabled()
      if words.isEmpty {
        SpeakButton { words = $0 }.labelStyle(.iconOnly).foregroundStyle(Color.ink)
      } else {
        Button("Clear", systemImage: "xmark.circle.fill") { words = "" }.labelStyle(.iconOnly)
          .foregroundStyle(Color.ink2)
      }
    }
    .buttonStyle(.plain)
    .padding(.horizontal, 16)
    .frame(height: 48)
    .contentShape(.capsule)
    .onTapGesture { typing = true }
    .glassEffect(.regular.interactive(), in: .capsule)
  }

  private func end() {
    (words, isOn) = ("", false)
  }
}

/// Whether every word looked for is in what is there.
func isFound(_ words: String, in text: String) -> Bool {
  words.split(whereSeparator: \.isWhitespace).allSatisfy { text.localizedStandardContains($0) }
}
