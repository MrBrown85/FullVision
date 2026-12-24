import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// What a press on a card's type, or on one of its tags, does on a page that filters by them.
struct CardFilters {
  let type: @MainActor (Rules.NoteCard, Rules.ObservationType) -> Void
  let tag: @MainActor (Rules.NoteCard, Door.TagId) -> Void
}

/// One note about one student (web/ObservationCard.tsx), on any page that lists some. A press anywhere on it that is not on
/// another button opens it to change.
struct ObservationCard: View {
  let card: Rules.NoteCard
  let acts: NoteActs
  /// Only Observations filters by a card.
  var by: CardFilters?
  /// Open Concerns is pointed at, and would hide it.
  var isFaded = false
  /// What it goes by. Nil for the student's name: on their own page, it is the note's day.
  var heading: String?
  /// A link led to it.
  var isRevealed = false
  /// The keyboard is on it.
  var hasKeyboard = false
  @State private var isOver = false
  @FocusState private var isOnBin: Bool

  var body: some View {
    HStack(alignment: .top, spacing: Look.space3) {
      if let by, let kind = card.type {
        let does = "\(Labels.filterBy) \(card.typeName)"
        Button {
          by.type(card, kind)
        } label: {
          type
        }
        .buttonStyle(.plain)
        .help(does)
        .accessibilityLabel(does)
      } else {
        type
      }
      VStack(alignment: .leading, spacing: 2) {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Button {
            acts.edit(card)
          } label: {
            Text(heading ?? card.name).font(.system(size: Look.textMd, weight: .semibold))
          }
          .buttonStyle(.plain)
          .accessibilityLabel("\(Labels.editFor) \(card.name)")
          .accessibilityHeading(.h3)
          Text(card.others).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          Spacer(minLength: 0)
          Text(card.time).font(.system(size: Look.textXs)).monospacedDigit().foregroundStyle(Look.text3).fixedSize()
          bin
        }
        .frame(minHeight: 22)
        words
        about
        CardFollowUps(card: card, acts: acts)
      }
    }
    .padding(Look.space3)
    .background {
      RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface)
        .shadow(color: .black.opacity(0.08), radius: 1.5, y: 1)
    }
    .overlay {
      if isRevealed { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active) }
    }
    .contentShape(.rect(cornerRadius: Look.radius))
    .onTapGesture { acts.edit(card) }
    .onHover { isOver = $0 }
    .contextMenu {
      Button("\(Labels.editFor) \(card.name)") { acts.edit(card) }
      Button(Labels.followUp) { acts.followUp(card, nil) }
      Divider()
      Button(Labels.deleteObservation, role: .destructive, action: delete)
    }
    // A moment's wait keeps the feed still as the pointer crosses the bar.
    .opacity(isFaded ? 0.35 : 1)
    .animation(.easeOut(duration: Look.motionFast).delay(0.12), value: isFaded)
    .contentShape(.focusEffect, .rect(cornerRadius: Look.radius))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(card.name)
  }

  /// Seen while the card is pointed at, or has the keyboard.
  private var bin: some View {
    Button(action: delete) {
      Image(systemName: "trash").foregroundStyle(Look.text3).frame(width: 20, height: 20).contentShape(.rect)
    }
    .buttonStyle(.plain)
    .focused($isOnBin)
    .opacity(isOver || hasKeyboard || isOnBin ? 1 : 0)
    .help(Labels.delete)
    .accessibilityLabel(Labels.deleteObservation)
  }

  private func delete() { acts.remove(NoteCopy(card), followUps: card.followUps.list.count) }

  /// A fixed width, so the names line up.
  private var type: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
    return Text(card.typeName)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(card.type == .note ? Look.obsNoteOn : Look.onMark)
      .frame(width: 74, height: 22)
      .background(colour, in: shape)
      .overlay {
        if card.type == nil { shape.strokeBorder(Look.border2, style: StrokeStyle(lineWidth: 1, dash: [3])) }
      }
  }

  /// The web's fills for them (web/StarterLook.module.css).
  private var colour: Color {
    switch card.type {
    case .strength: Look.score3
    case .growth: Look.score4
    case .concern: Look.score2
    case .note: Look.obsNote
    case nil: .clear
    }
  }

  /// A private note's words wait for Show, because the teacher may be sharing the screen.
  private var words: some View {
    let isCovered = acts.isCovered(card)
    return HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      Text(isCovered ? Shared.hidden : card.text)
        .font(.system(size: Look.textMd))
        .lineSpacing(3)
        .foregroundStyle(isCovered ? Look.text3 : Look.text)
        .fixedSize(horizontal: false, vertical: true)
      if !card.privacy.isEmpty {
        ShowWords(name: card.name, isCovered: isCovered) { acts.toggle(card) }
      }
    }
    .frame(maxWidth: 560, alignment: .leading)
  }

  /// What goes with the note: whether it is private, what it is about, its tags, and the reports that quote it.
  @ViewBuilder private var about: some View {
    let parts = [card.privacy, card.context, card.work, card.competency, card.quoted]
    if !card.tags.isEmpty || parts.contains(where: { !$0.isEmpty }) {
      HStack(alignment: .bottom, spacing: Look.space3) {
        Wrapping(across: Look.space3, down: Look.space1) {
          if !card.privacy.isEmpty {
            Label(card.privacy, systemImage: "lock")
              .font(.system(size: Look.textXs, weight: .medium))
              .padding(.horizontal, Look.space2)
              .frame(height: 20)
              .background(Look.overlayHover, in: .capsule)
              .help(Labels.privateTip)
          }
          if !card.context.isEmpty { Text(card.context).foregroundStyle(Look.text3) }
          if !card.work.isEmpty { link(card.work).help(card.work) }
          if !card.competency.isEmpty { link(card.competency).help(Labels.linkedCompetency) }
          ForEach(card.tags, id: \.id) { tag in
            if let by {
              Button {
                by.tag(card, tag.id)
              } label: {
                named(tag)
              }
              .buttonStyle(.plain)
              .help(Labels.filterByTag)
            } else {
              named(tag)
            }
          }
        }
        Spacer(minLength: 0)
        if !card.quoted.isEmpty {
          Text(card.quoted)
            .font(.system(size: Look.textXs, weight: .semibold))
            .padding(.horizontal, 6)
            .frame(height: 18)
            .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.border) }
            .fixedSize()
        }
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      .padding(.top, 6)
    }
  }

  private func named(_ tag: Door.Tag) -> some View {
    HStack(spacing: 5) {
      if let colour = Look.given(tag.colour) { Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8) }
      Text(tag.name)
    }
  }

  private func link(_ name: String) -> some View {
    Text(name).fontWeight(.medium).foregroundStyle(Look.link).lineLimit(1).frame(maxWidth: 260, alignment: .leading)
      .fixedSize(horizontal: false, vertical: true)
  }
}
