import FullVisionKit
import SwiftUI
import TeacherKit

/// One observation in the feed (teacher-mobile/tab-observe.ts, cardHtml): the kind, the student, the words, and under
/// them the context, the assessment, the tags and "Quoted in Report N".
struct ObservationRow: View {
  let note: Rules.PhoneFeedNote
  private var card: Rules.NoteCard { note.card }
  @Environment(\.dynamicTypeSize) private var size

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      ObsBeside {
        TypeBlock(kind: card.type?.rawValue, word: card.typeName)
        Pair {
          Text(card.name).font(.headline).foregroundStyle(Color.ink)
        } trailing: {
          Text(card.time).font(.subheadline).foregroundStyle(Color.ink2)
        }
        if !size.isAccessibilitySize { Chevron() }
      }
      if !card.others.isEmpty { Text(card.others).font(.subheadline).foregroundStyle(Color.ink2) }
      NoteWords(card: card)
      meta
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
    .accessibilityHint("Opens it to edit")
  }

  @ViewBuilder private var meta: some View {
    if ![card.privacy, card.context, card.work, card.quoted].allSatisfy(\.isEmpty) || !card.tags.isEmpty {
      Flow(spacing: 6) {
        if !card.privacy.isEmpty {
          Label(card.privacy, systemImage: "lock")
            .labelStyle(.titleAndIcon).font(.caption).foregroundStyle(Color.ink2)
        }
        if !card.context.isEmpty { Text(card.context).font(.caption).foregroundStyle(Color.ink2) }
        if !card.work.isEmpty { TagChip(label: card.work) }
        ForEach(card.tags) { TagChip(label: $0.name) }
        if !card.quoted.isEmpty { Text(card.quoted).font(.caption.bold()).foregroundStyle(Color.action) }
      }
    }
  }
}

/// A note's words. A Concern's, a Note's and a reflection's wait for Show, because others may see the screen.
struct NoteWords: View {
  let card: Rules.NoteCard

  var body: some View {
    if card.isCovered {
      Text("Hidden on screen.").foregroundStyle(Color.ink2)
    } else {
      Text(card.text).foregroundStyle(Color.ink)
    }
  }
}

/// Show and Hide, on a note that never leaves the teacher.
struct ShowWords: View {
  let card: Rules.NoteCard
  let toggle: (String) -> Void

  var body: some View {
    if !card.privacy.isEmpty {
      Button(card.isCovered ? "Show" : "Hide") { toggle(card.key) }
        .buttonStyle(.borderless).font(.subheadline.weight(.semibold)).frame(minHeight: 44)
        .accessibilityLabel("\(card.isCovered ? "Show" : "Hide") Note About \(card.name)")
    }
  }
}

/// A student's face on the strip: their first name under their initials.
struct Face: View {
  let name: String
  /// A student's initials on their own colour; Sweep's icon on light blue.
  var initials = ""
  var color = Color.action
  var symbol: String?
  /// Only their observations are on the page.
  var isChosen = false
  @ScaledMetric(relativeTo: .body) private var circle: CGFloat = 48

  var body: some View {
    VStack(spacing: 4) {
      ZStack {
        Circle().fill(symbol == nil ? color : Color.said)
        if let symbol {
          Image(systemName: symbol).font(.body.weight(.semibold)).foregroundStyle(Color.action)
            .accessibilityHidden(true)
        } else {
          Text(initials).font(.callout.weight(.semibold)).foregroundStyle(.white)
        }
      }
      .frame(width: circle, height: circle)
      .overlay { if isChosen { Circle().strokeBorder(Color.action, lineWidth: 2.5).padding(-5) } }
      Text(name).font(.caption).fontWeight(isBlue ? .semibold : .regular)
        .foregroundStyle(isBlue ? Color.action : Color.ink2).lineLimit(1)
    }
    .frame(width: max(52, circle + 4))
    .contentShape(.rect)
  }

  private var isBlue: Bool { symbol != nil || isChosen }
}

/// A tap on a face is its button's; holding it does `held`. The strip is a list's heading, where a menu does not open.
struct FacePress: PrimitiveButtonStyle {
  let held: () -> Void

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .onTapGesture { configuration.trigger() }
      .onLongPressGesture(minimumDuration: 0.35, perform: held)
      .accessibilityAction(named: "Starters", held)
  }
}
