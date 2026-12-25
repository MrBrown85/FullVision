import SwiftUI
import TeacherKit

/// How the class did on each question of a quiz. A row opens the quiz at it (web/QuestionResults.tsx).
struct QuestionResults: View {
  let shown: Rules.QuestionResultsShown
  let isWide: Bool
  let work: Rules.Work?
  let open: (Door.QuestionId) -> Void

  var body: some View {
    ResultsSection(title: shown.title, count: shown.count) {
    } aside: {
    } content: {
      Wrapping(across: Look.space3, down: Look.space1) {
        ForEach(shown.legend, id: \.key) { each in
          HStack(spacing: Look.space1) {
            ResultMark(count: each)
            Text(each.name)
          }
        }
      }
      .font(.system(size: Look.textXs))
      .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 0) {
        ForEach(shown.lines, id: \.id) { line in
          Divider()
          if !line.passage.isEmpty {
            Text(line.passage).fontWeight(.semibold).padding(.top, Look.space2).accessibilityHidden(true)
          }
          Button {
            open(line.id)
          } label: {
            QuestionLine(line: line, isWide: isWide, work: work)
          }
          .buttonStyle(.plain)
          .pointerStyle(.link)
          .accessibilityLabel(line.spoken)
        }
      }
      .font(.system(size: Look.textSm))
    }
  }
}

private struct QuestionLine: View {
  let line: Rules.ResultLine
  let isWide: Bool
  let work: Rules.Work?

  var body: some View {
    HStack(spacing: Look.space3) {
      let parts =
        isWide
        ? AnyLayout(HStackLayout(alignment: .center, spacing: Look.space3))
        : AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space1))
      parts {
        question.frame(maxWidth: .infinity, alignment: .leading)
        VStack(alignment: .leading, spacing: Look.space1) {
          if line.dropped.isEmpty { results } else { Text(line.dropped).fontWeight(.semibold) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      Image(systemName: "chevron.right").imageScale(.small).foregroundStyle(Look.text3)
    }
    .padding(.vertical, 6)
    .frame(minHeight: 40)
    .contentShape(.rect)
  }

  private var question: some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      Text("\(Int(line.number))").bold()
      VStack(alignment: .leading, spacing: 0) {
        Text(line.prompt).lineLimit(2).help(line.prompt)
        let about = [line.competency, line.fullPoints].filter { !$0.isEmpty }.joined(separator: " · ")
        if !about.isEmpty {
          Text(about).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).lineLimit(1)
        }
      }
      if let work, let picture = line.picture { QuestionThumb(work: work, id: picture) }
    }
  }

  @ViewBuilder private var results: some View {
    HStack(spacing: Look.space2) {
      ResultBar(parts: line.bar)
      if !line.share.isEmpty { Text(line.share).bold().monospacedDigit() }
    }
    Wrapping(across: Look.space3, down: 2) {
      ForEach(line.counts, id: \.key) { each in
        HStack(spacing: Look.space1) {
          ResultMark(count: each)
          if line.isByLevel { Text(each.name) }
          Text("\(Int(each.count))").bold().monospacedDigit()
        }
        .help(each.name)
      }
      if !line.toAssess.isEmpty { Text(line.toAssess).fontWeight(.semibold) }
    }
    if !line.mostWrong.isEmpty {
      Text(line.mostWrong).font(.system(size: Look.textXs)).lineLimit(2).help(line.mostWrong)
    }
  }
}

/// Each result as wide as its count.
private struct ResultBar: View {
  let parts: [Rules.ResultCount]

  var body: some View {
    let all = max(1, parts.reduce(0) { $0 + $1.count })
    GeometryReader { room in
      HStack(spacing: 0) {
        ForEach(parts, id: \.key) { part in
          part.ink.frame(width: room.size.width * part.count / all)
        }
      }
    }
    .frame(height: 10)
    .background(Look.dividerSubtle)
    .clipShape(.capsule)
  }
}

/// A sign on its colour, or a level's colour alone.
private struct ResultMark: View {
  let count: Rules.ResultCount

  var body: some View {
    if count.sign.isEmpty {
      RoundedRectangle(cornerRadius: 2).fill(count.ink).frame(width: 8, height: 8)
    } else {
      Text(count.sign)
        .font(.system(size: 10, weight: .bold))
        .foregroundStyle(Look.onMark)
        .frame(width: 16, height: 16)
        .background(count.ink, in: .circle)
    }
  }
}

extension Rules.ResultCount {
  fileprivate var ink: Color {
    switch look {
    case .right: Look.mark3
    case .partly: Look.mark2
    case .wrong: Look.mark1
    case .level: Look.mark(level)
    case .blank: Look.score0
    case .waiting: Look.text3
    }
  }
}
