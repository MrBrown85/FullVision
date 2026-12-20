import FullVisionKit
import SwiftUI

/// One observation in the feed (teacher-mobile/tab-observe.ts, cardHtml): the kind, the student, the words, and under
/// them the context, the assessment, the tags and "Quoted in Report N".
struct ObservationRow: View {
  let card: ObsCard
  @Environment(\.dynamicTypeSize) private var size

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      ObsBeside {
        TypeBlock(kind: card.sentiment, word: card.kindLabel)
        Pair {
          Text(card.name).font(.headline).foregroundStyle(Color.ink)
        } trailing: {
          Text(ObsWhen.time(card.created)).font(.subheadline).foregroundStyle(Color.ink2)
        }
        if !size.isAccessibilitySize { Chevron() }
      }
      if !card.withText.isEmpty { Text(card.withText).font(.subheadline).foregroundStyle(Color.ink2) }
      Text(card.text).foregroundStyle(Color.ink)
      meta
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
    .accessibilityHint("Opens it to edit")
  }

  @ViewBuilder private var meta: some View {
    if card.isPrivate || !card.context.isEmpty || !card.assessment.isEmpty || !card.tags.isEmpty || card.quoted != nil {
      Flow(spacing: 6) {
        if card.isPrivate {
          Label(card.fromReflection ? "From a reflection. Not used in reports." : "Private", systemImage: "lock")
            .labelStyle(.titleAndIcon).font(.caption).foregroundStyle(Color.ink2)
        }
        if !card.context.isEmpty { Text(card.context).font(.caption).foregroundStyle(Color.ink2) }
        if !card.assessment.isEmpty { TagChip(label: card.assessment) }
        ForEach(card.tags, id: \.key) { TagChip(label: $0.label) }
        if let quoted = card.quoted { Text(quoted).font(.caption.bold()).foregroundStyle(Color.action) }
      }
    }
  }
}

/// A student's face on the strip: their first name under their initials.
struct Face: View {
  let name: String
  let label: String
  var symbol: String?
  @ScaledMetric(relativeTo: .body) private var circle: CGFloat = 44

  var body: some View {
    VStack(spacing: 4) {
      ZStack {
        Circle().fill(symbol == nil ? Color.said : Color.action)
        if let symbol {
          Image(systemName: symbol).foregroundStyle(.white).accessibilityHidden(true)
        } else {
          Text(Self.initials(label)).font(.subheadline.bold()).foregroundStyle(Color.ink)
        }
      }
      .frame(width: circle, height: circle)
      Text(name).font(.caption).foregroundStyle(Color.ink).multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
    }
    .frame(minWidth: 56, maxWidth: circle * 2)
    .contentShape(.rect)
  }

  static func initials(_ name: String) -> String {
    let words = name.split(separator: " ")
    return String([words.first, words.count > 1 ? words.last : nil].compactMap { $0?.first })
  }
}
