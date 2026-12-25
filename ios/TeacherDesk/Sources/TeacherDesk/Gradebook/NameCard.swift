import SwiftUI
import TeacherKit

/// The card on a student's name: their grade and how it has moved, their categories, and their missing work. What it
/// says, and where its line goes, are the page rules' (model/nameCard.ts); its sizes are the web card's
/// (web/NameCard.module.css).
struct NameCard: View {
  let name: String
  let card: Rules.NameCardShown

  static let width: CGFloat = 296

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(name).fontWeight(.bold).padding(.bottom, 4)
      HStack(alignment: .bottom, spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          // A long grade takes a second line, as on the web: "Developing (1.9)" beside the line of the year.
          Text(card.grade)
            .font(.system(size: 22, weight: .bold))
            .foregroundStyle(Self.colour(card.said.grade.level))
            .lineLimit(nil)
            .fixedSize(horizontal: false, vertical: true)
          if let move = card.said.move { moved(move) }
        }
        Spacer(minLength: 0)
        if !card.places.isEmpty { line }
      }
      if !card.said.categories.isEmpty { categories }
      if !card.said.missing.isEmpty { missing }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .lineLimit(1)
    .padding(Look.space3)
    .frame(width: Self.width, alignment: .leading)
    .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
    .accessibilityElement(children: .combine)
  }

  /// A level's colour, for the grade, its line, a bar and a figure.
  private static func colour(_ level: Double) -> Color { Look.level(level, none: Look.text3) }

  /// The same for a small grade, in the darker words of a score (docs/decisions/2026-12-23-darker-grade-words.md).
  private static func words(_ level: Double) -> Color { Look.markWords(level) }

  /// ▲ 5% Since Oct 26, green going up and red going down.
  private func moved(_ move: Door.CardMove) -> some View {
    HStack(spacing: 4) {
      Image(systemName: move.isUp ? "arrowtriangle.up.fill" : "arrowtriangle.down.fill").font(.system(size: 8))
      Text(move.words)
    }
    .font(.system(size: Look.textSm, weight: .semibold))
    .foregroundStyle(move.isUp ? Look.score3Dark : Look.score1Dark)
  }

  /// The grade over the year, with a dot where it is now.
  private var line: some View {
    let level = Self.colour(card.said.grade.level)
    let places = card.places.map { CGPoint(x: $0.x, y: $0.y) }
    return ZStack {
      Path { path in path.addLines(places) }
        .stroke(level, style: StrokeStyle(lineWidth: 1.75, lineCap: .round, lineJoin: .round))
      if let end = places.last {
        Path(ellipseIn: CGRect(x: end.x - 3, y: end.y - 3, width: 6, height: 6)).fill(level)
      }
    }
    .frame(width: card.lineSize.width, height: card.lineSize.height)
    .accessibilityLabel(card.lineWords)
  }

  /// A bar for each category, as wide as its share of the grade and as full as its grade, over a row for each.
  private var categories: some View {
    let all = card.said.categories
    let shares = all.reduce(0) { $0 + $1.share }
    return VStack(alignment: .leading, spacing: 0) {
      GeometryReader { room in
        let wide = room.size.width - Look.space2 * CGFloat(all.count - 1)
        HStack(spacing: Look.space2) {
          ForEach(all.indices, id: \.self) { at in
            let whole = shares > 0 ? wide * all[at].share / shares : wide / CGFloat(all.count)
            Look.segTrack
              .overlay(alignment: .leading) {
                Self.colour(all[at].grade.level).frame(width: whole * all[at].fill / 100)
              }
              .frame(width: whole)
              .clipShape(.rect(cornerRadius: 4))
          }
        }
      }
      .frame(height: 10)
      .padding(.top, Look.space3)
      .padding(.bottom, Look.space2)
      .accessibilityLabel(card.bars)
      ForEach(all.indices, id: \.self) { at in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(all[at].name)
          Text(card.shares[at]).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).layoutPriority(1)
          Spacer(minLength: 0)
          Text(all[at].grade.text.isEmpty ? "—" : all[at].grade.text)
            .fontWeight(.bold)
            .foregroundStyle(Self.words(all[at].grade.level))
            .layoutPriority(1)
        }
        .padding(.vertical, 1)
      }
    }
  }

  /// Up to five missing pieces with what each would add if handed in, how many more there are, and the grade with
  /// all of them in.
  private var missing: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .firstTextBaseline) {
        Text(card.missingHead)
        Spacer(minLength: 0)
        if !card.gainsHead.isEmpty { Text(card.gainsHead) }
      }
      .font(.system(size: Look.textSm, weight: .bold))
      .foregroundStyle(Look.text2)
      .padding(.top, 12)
      ForEach(card.said.missing.indices, id: \.self) { at in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(card.said.missing[at].title)
          Spacer(minLength: 0)
          Text(card.said.missing[at].day).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
            .layoutPriority(1)
          if !card.gainsHead.isEmpty {
            Text(card.gains[at])
              .font(.system(size: Look.textSm, weight: .bold))
              .foregroundStyle(Look.score3Dark)
              .frame(width: 38, alignment: .trailing)
          }
        }
        .padding(.vertical, 1)
      }
      if !card.more.isEmpty {
        Text(card.more).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
          .padding(.vertical, 1)
      }
      if let all = card.said.withAll {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Text(all.words)
          Spacer(minLength: 0)
          Text(all.grade.text).fontWeight(.bold).foregroundStyle(Self.words(all.grade.level))
        }
        .fontWeight(.semibold)
        .padding(.top, Look.space2)
        .overlay(alignment: .top) { Look.dividerMedium.frame(height: 1) }
        .padding(.top, 4)
      }
    }
  }
}
