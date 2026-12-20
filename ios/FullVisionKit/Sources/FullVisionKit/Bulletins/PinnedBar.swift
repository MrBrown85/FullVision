import SwiftUI

/// The pinned reminder held at the top of Bulletins, the same in the students' app and the teacher's: its words bring it
/// into view, and the circle ticks and hides it on this phone.
public struct PinnedBar: View {
  let words: String
  /// "Until Wednesday", or nil.
  let until: String?
  let open: () -> Void
  let hide: () -> Void
  @State private var ticked = false

  public init(body: String, until: String?, open: @escaping () -> Void, hide: @escaping () -> Void) {
    let line = body.split(separator: "\n").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
    (words, self.until, self.open, self.hide) = (line.isEmpty ? "Reminder" : line, until, open, hide)
  }

  public var body: some View {
    HStack(spacing: 10) {
      Button(action: open) {
        HStack(spacing: 10) {
          Image(systemName: "pin.fill").accessibilityHidden(true)
          VStack(alignment: .leading, spacing: 2) {
            Text(words).font(.subheadline.bold()).lineLimit(2).multilineTextAlignment(.leading)
            if let until { Text(until).font(.footnote.weight(.semibold)) }
          }
          Spacer(minLength: 0)
        }
        .contentShape(.rect)
      }
      .accessibilityHint("Shows the reminder")
      Button("Hide This Reminder", systemImage: ticked ? "checkmark.circle.fill" : "circle") {
        ticked = true
        Task {
          try? await Task.sleep(for: .milliseconds(250))
          hide()
        }
      }
      .labelStyle(.iconOnly)
      .font(.title2)
      .contentTransition(.symbolEffect(.replace))
      .frame(minWidth: 44, minHeight: 44)
      .disabled(ticked)
    }
    .buttonStyle(.plain)
    .padding(.vertical, 8)
    .padding(.leading, 14)
    .padding(.trailing, 6)
    .foregroundStyle(Color(hex: 0x2B1D00))
    .background(Color(hex: 0xFFC400), in: .rect(cornerRadius: 16))
    .shadow(color: Color(hex: 0x785000).opacity(0.28), radius: 9, y: 4)
    .padding(.horizontal, 12)
    .frame(maxWidth: 720)
    .sensoryFeedback(.success, trigger: ticked) { _, on in on }
  }
}
