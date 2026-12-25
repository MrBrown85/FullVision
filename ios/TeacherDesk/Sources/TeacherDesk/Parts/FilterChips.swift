import SwiftUI

/// A chip for each filter that is on: a press takes it off. They have the room their line leaves, and one that doesn't
/// fit is left off whole, with those after it.
struct FilterChips: View {
  struct Chip {
    let key: String
    let text: String
    /// What a press does, for the pointer and for VoiceOver.
    let tip: String
    let spoken: String
    let remove: () -> Void
  }

  let chips: [Chip]
  /// Gives the keyboard to the Filter button, once a chip has been pressed.
  let toFilter: () -> Void

  var body: some View {
    ZStack(alignment: .leading) {
      // Asks for the room of one, so the toolbar takes another line before it shows none.
      if let first = chips.first { look(first).hidden().frame(minWidth: 0) }
      ViewThatFits(in: .horizontal) {
        ForEach((0...chips.count).reversed(), id: \.self) { count in
          HStack(spacing: 6) { ForEach(chips.prefix(count), id: \.key, content: chip) }
        }
      }
      .frame(minWidth: 0, idealWidth: 0, maxWidth: .infinity, alignment: .leading)
    }
  }

  private func chip(_ chip: Chip) -> some View {
    Button {
      chip.remove()
      toFilter()
    } label: {
      look(chip)
    }
    .buttonStyle(.plain)
    .help(chip.tip)
    .accessibilityLabel(chip.spoken)
  }

  private func look(_ chip: Chip) -> some View {
    HStack(spacing: 6) {
      Text(chip.text).lineLimit(1).fixedSize()
      Image(systemName: "xmark").imageScale(.small)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
    .foregroundStyle(Look.link)
    .padding(.horizontal, Look.space2)
    .frame(height: 24)
    .background(Look.active.opacity(0.1), in: .rect(cornerRadius: 8))
  }
}
