import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Plays every recording of a card still to grade, one after another (web/AssignmentCard.tsx).
struct ListenToAll: View {
  let card: Rules.WorkCard
  let model: AssignmentsModel
  @State private var reels: [CardDeck.Reel] = []

  private struct Asked: Equatable {
    let version: Int
    let toGrade: [Door.StudentId]
  }

  var body: some View {
    // Not a Group: with nothing in it, that is never drawn, and never reads what there is to hear.
    ZStack {
      if !reels.isEmpty {
        Button(Labels.listenToAll, systemImage: "play.fill") { model.deck.listen(to: reels) }
          .buttonStyle(.main)
      }
    }
    .task(id: Asked(version: model.desk.version, toGrade: card.toGrade)) {
      let sounds = try? await model.rules.soundsToHear(model.classId, assessmentId: card.id, toGrade: card.toGrade)
      if !Task.isCancelled {
        reels = (sounds ?? []).map { CardDeck.Reel(cell: model.cell(card.id, $0.studentId), sound: $0.sound) }
      }
    }
  }
}

/// Over the page: what plays, and Listen to All while it is on (web/recording/ListenBar.tsx). The Grader has a player of
/// its own.
struct DeckOver: ViewModifier {
  let model: AssignmentsModel

  func body(content: Content) -> some View {
    let deck = model.deck
    content
      .background(alignment: .topLeading) {
        if let page = deck.page { SoundInWindow(sound: page).frame(width: 1, height: 1) }
      }
      .overlay(alignment: .bottom) {
        if let all = deck.all, let reel = deck.reel { bar(all, reel).padding(Look.space4) }
      }
      .onChange(of: model.grader == nil) { if model.grader != nil { deck.pause() } }
  }

  private func bar(_ all: CardDeck.All, _ reel: CardDeck.Reel) -> some View {
    let deck = model.deck
    return HStack(spacing: Look.space3) {
      PlayRound(isPlaying: deck.isPlaying, size: 36) { deck.toggle(reel) }
      VStack(alignment: .leading, spacing: 0) {
        Text(reel.sound.whose).font(.system(size: Look.textSm, weight: .bold)).lineLimit(1)
        Text("\(all.at + 1) of \(all.reels.count)").font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      }
      SoundTime(at: deck.time(of: reel), total: reel.sound.total, rules: model.rules)
        .font(.system(size: Look.textXs, weight: .semibold))
      Button(Labels.nextOne, action: deck.step)
      Button("×", action: deck.closeAll).help(Labels.close).accessibilityLabel(Labels.close)
    }
    .buttonStyle(SmallPill(height: 28))
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .background(Look.surface, in: .rect(cornerRadius: Look.radiusLg))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusLg).strokeBorder(Look.dividerMedium) }
    .shadow(color: .black.opacity(0.18), radius: 12, y: 4)
    .frame(maxWidth: 560)
    .fixedSize(horizontal: false, vertical: true)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.listenToAll)
  }
}
