import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// One note about one student (web/ObservationCard.tsx).
struct ObservationCard: View {
  let card: Rules.NoteCard
  let model: ObservationsModel
  /// What it goes by. Nil for the student's name: on their own page, it is the note's day.
  var heading: String?

  var body: some View {
    HStack(alignment: .top, spacing: Look.space3) {
      if let kind = card.type {
        let does = "\(Labels.filterBy) \(card.typeName)"
        Button {
          model.press(card) { model.filter(type: kind) }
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
          Text(heading ?? card.name)
            .font(.system(size: Look.textMd, weight: .semibold))
            .accessibilityAddTraits(.isHeader)
            .accessibilityHeading(.h3)
          Text(card.others).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          Spacer(minLength: 0)
          Text(card.time).font(.system(size: Look.textXs)).monospacedDigit().foregroundStyle(Look.text3).fixedSize()
        }
        .frame(minHeight: 22)
        words
        about
      }
    }
    .padding(Look.space3)
    .background {
      RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface)
        .shadow(color: .black.opacity(0.08), radius: 1.5, y: 1)
    }
    // A moment's wait keeps the feed still as the pointer crosses the bar.
    .opacity(model.isPreviewing && !card.isOpenConcern ? 0.35 : 1)
    .animation(.easeOut(duration: Look.motionFast).delay(0.12), value: model.isPreviewing)
    .contentShape(.focusEffect, .rect(cornerRadius: Look.radius))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(card.name)
  }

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
    let isCovered = model.isCovered(card)
    return HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      Text(isCovered ? Shared.hidden : card.text)
        .font(.system(size: Look.textMd))
        .lineSpacing(3)
        .foregroundStyle(isCovered ? Look.text3 : Look.text)
        .fixedSize(horizontal: false, vertical: true)
      if !card.privacy.isEmpty {
        let does = isCovered ? Shared.show : Shared.hide
        Button(does) { model.toggle(card) }
          .buttonStyle(.plain)
          .font(.system(size: Look.textSm, weight: .semibold))
          .foregroundStyle(Look.link)
          .accessibilityLabel("\(does) Note About \(card.name)")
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
            Button {
              model.press(card) { model.filter(tag: tag.id) }
            } label: {
              HStack(spacing: 5) {
                if let colour = Look.given(tag.colour) {
                  Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8)
                }
                Text(tag.name)
              }
            }
            .buttonStyle(.plain)
            .help(Labels.filterByTag)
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

  private func link(_ name: String) -> some View {
    Text(name).fontWeight(.medium).foregroundStyle(Look.link).lineLimit(1).frame(maxWidth: 260, alignment: .leading)
      .fixedSize(horizontal: false, vertical: true)
  }
}
