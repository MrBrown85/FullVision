import SwiftUI
import TeacherKit

/// The card on a Class Average: how the class did, at a glance. What it says is the page rules'
/// (model/averageCard.ts); its sizes are the web card's (web/AverageCard.module.css).
struct AverageCard: View {
  let card: Rules.AverageCardShown

  static let width: CGFloat = 300

  private typealias Labels = Rules.GradebookLabels

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      part(Labels.classAverage) {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(card.average.text.isEmpty ? "—" : card.average.text)
            .font(.system(size: 24, weight: .bold))
            .foregroundStyle(Look.mark(card.average.level))
          Text(card.average.word).fontWeight(.semibold)
          Spacer(minLength: 0)
          Text(card.scored)
        }
        .foregroundStyle(Look.text2)
      }
      if card.levels.contains(where: { !$0.students.isEmpty }) {
        part(Labels.proficiency) { LevelBar(levels: card.levels) }
      }
      if !card.figures.isEmpty { figures }
      if StatusCounts.has(card.standing) {
        part(Labels.completion) { HStack(spacing: Look.space4) { StatusCounts(standing: card.standing) } }
      }
      HStack {
        Text(Labels.viewResults)
        Spacer(minLength: 0)
        Image(systemName: "chevron.right").imageScale(.small)
      }
      .fontWeight(.semibold)
      .foregroundStyle(Look.mark4Words)
      .padding(.top, Look.space3)
      .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text)
    .lineLimit(1)
    .padding(Look.space4)
    .frame(width: Self.width)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
    .accessibilityElement(children: .combine)
  }

  private func part(_ title: String, @ViewBuilder _ content: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(title).fontWeight(.bold).foregroundStyle(Look.text2)
      content()
    }
  }

  private var figures: some View {
    HStack(spacing: Look.space2) {
      ForEach(card.figures, id: \.name) { figure in
        VStack(alignment: .leading, spacing: 1) {
          Text(figure.name).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
          Text(figure.value).font(.system(size: Look.textMd, weight: .bold))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
  }
}
