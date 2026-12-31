import FullVisionKit
import SwiftUI

/// The round initials the phone page puts beside a name, in the colour its hash of the id picks
/// (teacher-mobile/components.ts, avatarColor).
struct Avatar: View {
  let id: String, initials: String
  @ScaledMetric private var size: CGFloat

  init(id: String, initials: String, size: CGFloat = 36) {
    (self.id, self.initials) = (id, initials)
    _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
  }

  private static let palette: [UInt32] = [
    0x2E7D32, 0x1565C0, 0x7B1FA2, 0xC62828, 0xC54600, 0x283593, 0x00695C, 0xAD1457, 0x4E342E, 0x00838F, 0x4A7C2A,
    0x6A1B9A, 0xBF360C, 0x1A237E, 0x004D40,
  ]

  private var color: Color {
    let hash = id.utf16.reduce(0) { Int(Int32(truncatingIfNeeded: $0 &<< 5)) &- $0 &+ Int($1) }
    return Color(hex: Self.palette[abs(hash) % Self.palette.count])
  }

  var body: some View {
    Text(initials)
      .font(.system(size: size * 0.4, weight: .semibold))
      .foregroundStyle(.white)
      .frame(width: size, height: size)
      .background(color, in: .circle)
      .accessibilityHidden(true)
  }
}

/// A short word in a tinted pill: IEP, MOD, ELL, a result.
struct LevelPill: View {
  let text: String
  var level = 0

  var body: some View {
    let look = LevelLook(level)
    Text(text)
      .font(.subheadline.weight(.semibold))
      .foregroundStyle(look.text)
      .padding(.horizontal, 10)
      .padding(.vertical, 4)
      .background(look.tint, in: .capsule)
      .overlay { Capsule().stroke(look.line) }
  }
}

/// IEP, MOD and ELL after a name.
struct DesignationBadges: View {
  let badges: [String]

  var body: some View {
    ForEach(badges, id: \.self) { badge in
      Text(badge).font(.caption2.bold()).foregroundStyle(Color.ink2)
        .padding(.horizontal, 6).padding(.vertical, 2)
        .background(Color.hairline, in: .rect(cornerRadius: 4))
    }
  }
}

/// Four bars, each taller than the last, up to a level. The one they are at has a line round it.
struct LevelBars: View {
  let bars: Int, level: Int
  private static let heights: [CGFloat] = [16, 26, 38, 50]

  var body: some View {
    HStack(alignment: .bottom, spacing: 5) {
      ForEach(1...4, id: \.self) { step in
        RoundedRectangle(cornerRadius: 4)
          .fill(step <= bars ? LevelLook(level).text : Color.inset)
          .frame(width: 24, height: Self.heights[step - 1])
          .overlay {
            if step == bars {
              RoundedRectangle(cornerRadius: 6.5).stroke(LevelLook(level).text, lineWidth: 1.5).padding(-2.75)
            }
          }
      }
    }
    .padding([.top, .trailing], 3)
    .accessibilityHidden(true)
  }
}

/// Side by side, or one under the other at the largest text sizes, where a word would otherwise break.
struct Beside<Content: View>: View {
  @Environment(\.dynamicTypeSize) private var size
  @ViewBuilder var content: Content

  var body: some View {
    let layout =
      size.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 12))
    layout { content }.frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// The student's own words, cut at five lines with More (the phone's five-line cut).
struct Words: View {
  let text: String
  @State private var open = false
  @State private var shown: CGFloat = 0
  @State private var whole: CGFloat = 0

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(text)
        .lineLimit(open ? nil : 5)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color.said, in: .rect(cornerRadius: 12))
        .onGeometryChange(for: CGFloat.self) {
          $0.size.height
        } action: {
          if !open { shown = $0 }
        }
        .background(alignment: .top) {
          Text(text).padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .fixedSize(horizontal: false, vertical: true)
            .hidden()
            .onGeometryChange(for: CGFloat.self) {
              $0.size.height
            } action: {
              whole = $0
            }
        }
      if whole > shown + 1 || open {
        Button {
          open.toggle()
        } label: {
          Text(open ? "Less" : "More").font(.subheadline.weight(.semibold))
            .frame(minWidth: 44, minHeight: 44, alignment: .leading)
        }
      }
    }
  }
}

extension Color {
  /// A row or a bar set into a white card (--surface-2).
  static let inset = Color(hex: 0xE5E5EA)
  /// The blue of a pale button's words: Apple's own tint on its pale fill passes the contrast audit only just.
  static let paleButton = Color(hex: 0x00509E)
}
