import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Every piece, already open to read, and the chips that narrow it (features/student/web/YourWork.tsx).
struct YourWorkPart: View {
  let tab: Rules.OverviewTab
  let model: StudentModel
  let studentId: Door.StudentId
  let grade: (Door.AssessmentId) -> Void

  var body: some View {
    let visit = model.visit
    VStack(alignment: .leading, spacing: Look.space2) {
      Wrapping(across: Look.space2, down: Look.space2, fillsLast: true) {
        PartTitle(Labels.allYourWork, size: 22, level: .h3).padding(.trailing, Look.space4)
        HStack(spacing: Look.space2) {
          ShowChips(chips: pieceChips(), chosen: visit.filter) { visit.filter = $0 }
          if let id = visit.competency {
            let bars = tab.overview.competencies?.groups.flatMap(\.bars)
            let name = bars?.first { $0.id == id }?.name ?? Labels.competency
            OnlyChip(name: name, spoken: "Only \(name): show all work") { visit.competency = nil }
              .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.active) }
          }
        }
        .fixedSize()
        .frame(maxWidth: .infinity, alignment: .trailing)
      }
      // Only what is on screen is drawn: a year's work is far longer than the page.
      LazyVStack(spacing: 0) {
        ForEach(tab.work, id: \.piece.id) { one in
          if one.piece.id != tab.work.first?.piece.id { Look.border.frame(height: 1) }
          PieceToRead(
            one: one, isFlashing: visit.flashing == one.piece.id, model: model, studentId: studentId, grade: grade
          )
          .id(OverviewPlace.piece(one.piece.id))
        }
        if tab.work.isEmpty, model.isWhole {
          Text(Labels.nothingHere)
            .foregroundStyle(Look.text2)
            .padding(Look.space5)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
      .boxed()
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// All, Assessed and Missing, with their counts when they are given.
@MainActor
func pieceChips(_ count: (Rules.PieceFilter) -> Double? = { _ in nil }) -> [ShowChips<Rules.PieceFilter>.Chip] {
  func chip(_ id: Rules.PieceFilter, _ name: String) -> ShowChips<Rules.PieceFilter>.Chip {
    ShowChips.Chip(id: id, name: name, count: count(id))
  }
  return [chip(.all, Labels.all), chip(.assessed, Labels.assessed), chip(.missing, Labels.missing)]
}

private struct PieceToRead: View {
  let one: Rules.OverviewPiece
  let isFlashing: Bool
  let model: StudentModel
  let studentId: Door.StudentId
  let grade: (Door.AssessmentId) -> Void
  @State private var isOver = false
  @FocusState private var isAt: Bool
  @Environment(\.overviewSizes) private var sizes

  var body: some View {
    let piece = one.piece
    let feedback = one.feedback
    let isRead = !feedback.comment.isEmpty || !feedback.rows.isEmpty || !piece.task.isEmpty
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space4) {
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: Look.space2) {
            PartTitle(piece.title, size: sizes.read, level: .h4)
            PieceStatusPill(status: piece.status)
          }
          Text(piece.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        Spacer(minLength: 0)
        // The teacher's own: it shows when the piece is pointed at, and VoiceOver always has it.
        Button(piece.status == .missing ? Labels.enterScore : Labels.openInAssignments) {
          model.openAssessment(piece.id)
        }
        .buttonStyle(.blueWords)
        .font(.system(size: Look.textSm, weight: .semibold))
        .focused($isAt)
        .opacity(isOver || isAt ? 1 : 0)
        .animation(.easeInOut(duration: Look.durationMicro), value: isOver || isAt)
        PieceScoreShown(score: piece.score, gain: piece.gain)
      }
      if one.handedIn != nil || isRead {
        HStack(alignment: .top, spacing: Look.space5) {
          if let work = one.handedIn {
            HandedInPart(work: work, id: piece.id, title: piece.title, model: model, studentId: studentId, grade: grade)
          }
          if isRead {
            VStack(alignment: .leading, spacing: Look.space3) {
              FeedbackPart(feedback: feedback, size: sizes.read)
              if !piece.task.isEmpty {
                Text(piece.task)
                  .font(.system(size: sizes.read))
                  .foregroundStyle(Look.text2)
                  .fixedSize(horizontal: false, vertical: true)
              }
            }
            .frame(maxWidth: 980, alignment: .leading)
          }
        }
      }
    }
    .padding(.horizontal, sizes.room)
    .padding(.vertical, Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(isFlashing ? Look.activeLight : .clear)
    .overlay(alignment: .leading) { if isFlashing { Look.active.frame(width: 3) } }
    .animation(Look.motionEase(0.2), value: isFlashing)
    .contentShape(.rect)
    .onHover { isOver = $0 }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(piece.title)
  }
}
