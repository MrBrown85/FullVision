import SwiftUI

/// What the top bar says beside a name (web/Bar.module.css, `.needs`, and WorkChips.module.css).
struct BarChip: View {
  let words: String
  var ink = Look.text
  var fill = Look.dividerSubtle

  var body: some View {
    Text(words)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(ink)
      .lineLimit(1)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(fill, in: .rect(cornerRadius: 9))
      .fixedSize()
  }
}

/// A few words on a fill of their own.
struct Chip: View {
  let words: String
  var ink = Look.text
  var fill = Look.controlFill

  var body: some View {
    Text(words)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(ink)
      .lineLimit(1)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 3)
      .background(fill, in: .rect(cornerRadius: Look.radiusSm))
  }
}
