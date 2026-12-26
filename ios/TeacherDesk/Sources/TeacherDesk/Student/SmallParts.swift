import SwiftUI

/// The small white button with blue words that opens a box to write in (features/student/web/Goals.module.css, `chip`).
struct ChipButton: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    Face(isPressed: configuration.isPressed) { configuration.label }
  }

  private struct Face<Words: View>: View {
    let isPressed: Bool
    @ViewBuilder let words: Words
    @State private var isOver = false

    var body: some View {
      let shape = RoundedRectangle(cornerRadius: 6)
      words
        .font(.system(size: Look.textSm, weight: .semibold))
        .foregroundStyle(Look.link)
        .padding(.horizontal, 10)
        .frame(minHeight: 26)
        .background(Look.surface, in: shape)
        .overlay { shape.strokeBorder(isOver ? Look.active : Look.border) }
        .opacity(isPressed ? 0.7 : 1)
        .contentShape(.rect)
        .onHover { isOver = $0 }
        .fixedSize()
    }
  }
}

/// Outlined, with red words.
struct RemoveButton: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    DeskButtonFace(kind: .outline, isPressed: configuration.isPressed, role: nil) {
      configuration.label.foregroundStyle(Look.danger)
    }
  }
}

/// A part folded away behind its own line, with a triangle at the front that turns down as it opens.
struct Folded: DisclosureGroupStyle {
  var ink = Look.text

  func makeBody(configuration: Configuration) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Button {
        configuration.isExpanded.toggle()
      } label: {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Image(systemName: configuration.isExpanded ? "arrowtriangle.down.fill" : "arrowtriangle.right.fill")
            .font(.system(size: 11))
            .frame(width: 12)
            .accessibilityHidden(true)
          configuration.label
        }
        .foregroundStyle(ink)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
      }
      .buttonStyle(.bare)
      .accessibilityValue(configuration.isExpanded ? "expanded" : "collapsed")
      if configuration.isExpanded { configuration.content }
    }
  }
}
