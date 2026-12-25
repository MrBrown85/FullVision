import AppKit
import SwiftUI

/// The house Print box: what prints at the right, beside a picture of each page as it will come out, over a line that
/// says how many (ui/PrintBox.tsx).
struct PrintLook<Picture: View, Settings: View, Said: View, Buttons: View>: View {
  let title: String
  /// Beside the title: whose, or what of.
  let about: String
  /// Between the groups of choices.
  var gap = Look.space2
  @ViewBuilder let picture: Picture
  @ViewBuilder let settings: Settings
  @ViewBuilder let said: Said
  @ViewBuilder let buttons: Buttons

  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: Look.space3) {
        Text(title).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(about).foregroundStyle(Look.text2)
        Spacer()
      }
      .frame(minHeight: 1.35 * Look.textXl)
      .modifier(Edge())
      Look.dividerMedium.frame(height: 1)
      HStack(spacing: 0) {
        VStack(spacing: Look.space3) { picture }
          .frame(width: 360)
          .frame(maxHeight: .infinity)
          .background(Look.bg)
        Look.dividerMedium.frame(width: 1)
        ScrollView {
          VStack(alignment: .leading, spacing: gap) { settings }
            .padding(.horizontal, Look.space6)
            .padding(.vertical, Look.space3)
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      Look.dividerMedium.frame(height: 1)
      HStack(spacing: Look.space3) {
        said.fontWeight(.medium)
        Spacer()
        buttons
      }
      .modifier(Edge())
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    // As tall as a small laptop's screen lets it be.
    .frame(width: 960, height: min(720, (NSScreen.main?.visibleFrame.height ?? 800) - 48))
    .background(Look.surface)
  }

  private struct Edge: ViewModifier {
    func body(content: Content) -> some View {
      content.padding(.horizontal, Look.space6).padding(.vertical, Look.space3)
    }
  }
}

/// Previous and Next Page, and which this is.
struct PageTurns: View {
  let words: String
  let at: Int
  let count: Int
  let previous: String
  let next: String
  let turn: (Int) -> Void

  var body: some View {
    HStack(spacing: Look.space3) {
      arrow(previous, to: at - 1).rotationEffect(.degrees(180))
      Text(words).fontWeight(.medium).monospacedDigit()
      arrow(next, to: at + 1)
    }
  }

  private func arrow(_ name: String, to page: Int) -> some View {
    Button {
      turn(page)
    } label: {
      Drawing.next
        .frame(width: Look.controlH, height: Look.controlH)
        .background(Look.overlayHover, in: .rect(cornerRadius: Look.radiusSm))
    }
    .buttonStyle(.bare)
    .accessibilityLabel(name)
    .help(name)
    .disabled(!(0..<count).contains(page))
    .opacity((0..<count).contains(page) ? 1 : 0.45)
  }
}

/// A named group of choices, each a row in one bordered card.
struct PrintPart<Rows: View>: View {
  let name: String
  let hasLines: Bool
  @ViewBuilder let rows: Rows

  init(_ name: String, hasLines: Bool = false, @ViewBuilder rows: () -> Rows) {
    (self.name, self.hasLines, self.rows) = (name, hasLines, rows())
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(name)
        .frame(minHeight: 1.35 * Look.textSm)
        .font(.system(size: Look.textSm, weight: .semibold))
        .foregroundStyle(Look.text2)
        .accessibilityAddTraits(.isHeader)
        .accessibilityHeading(.h3)
      VStack(spacing: 0) {
        Group(subviews: rows) { rows in
          ForEach(rows) { row in
            if hasLines, row.id != rows.first?.id { Look.dividerMedium.frame(height: 1) }
            row
          }
        }
      }
      .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.dividerMedium) }
    }
  }
}

/// One choice: its name, and what it is set to at the other end.
struct PrintRow<Choice: View>: View {
  let name: String
  var least: CGFloat = 34
  @ViewBuilder let choice: Choice
  @Environment(\.isEnabled) private var isEnabled

  init(_ name: String, least: CGFloat = 34, @ViewBuilder choice: () -> Choice) {
    (self.name, self.least, self.choice) = (name, least, choice())
  }

  var body: some View {
    HStack(spacing: Look.space3) {
      Text(name).accessibilityHidden(true)
      Spacer(minLength: 0)
      choice.labelsHidden().fixedSize()
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 1)
    .frame(minHeight: least)
    .opacity(isEnabled ? 1 : 0.45)
  }
}

/// The name at the top of a wide box (ui/Box.module.css).
struct BoxTitle: View {
  let words: String

  init(_ words: String) { self.words = words }

  var body: some View {
    Text(words)
      .font(.system(size: Look.textXl, weight: .semibold))
      .fixedSize(horizontal: false, vertical: true)
      .accessibilityAddTraits(.isHeader)
      .accessibilityHeading(.h2)
  }
}
