import SwiftUI
import TeacherKit

/// The Level Spread Bar: how many are at each level, as a bar and as counts under it. Nothing when nobody has one
/// (ui/LevelBar.tsx).
struct LevelBar: View {
  let levels: [Door.LevelCount]

  var body: some View {
    let held = levels.filter { !$0.students.isEmpty }
    if !held.isEmpty {
      VStack(alignment: .leading, spacing: Look.space2) {
        GeometryReader { room in
          let gaps = 2 * CGFloat(held.count - 1)
          let each = (room.size.width - gaps) / CGFloat(held.reduce(0) { $0 + $1.students.count })
          HStack(spacing: 2) {
            ForEach(held, id: \.level) { Look.mark($0.level).frame(width: each * CGFloat($0.students.count)) }
          }
        }
        .frame(height: 10)
        .clipShape(.capsule)
        .accessibilityHidden(true)
        HStack(spacing: Look.space1) {
          ForEach(levels, id: \.level) { level in
            VStack(alignment: .leading, spacing: 1) {
              Text("\(level.students.count)")
                .font(.system(size: Look.textMd, weight: .bold))
                .foregroundStyle(Look.markWords(level.level))
              Text(level.name).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
          }
        }
      }
      .lineLimit(1)
    }
  }
}

/// A small square in a level's colour, beside its name.
struct LevelDot: View {
  let level: Double

  var body: some View {
    RoundedRectangle(cornerRadius: 2).fill(Look.mark(level)).frame(width: 8, height: 8).accessibilityHidden(true)
  }
}
