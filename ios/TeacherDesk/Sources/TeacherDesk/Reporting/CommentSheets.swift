import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// A sheet with its title, and Done.
private struct DoneSheet<Inside: View>: View {
  let title: String
  @ViewBuilder let inside: Inside
  @Environment(\.shutsBox) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack {
        BoxTitle(title)
        Spacer()
        Button(Labels.done) { dismiss() }.buttonStyle(.main).keyboardShortcut(.defaultAction)
      }
      .padding(.horizontal, Look.space6)
      .padding(.top, Look.space4)
      .padding(.bottom, Look.space2)
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space2) { inside }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.horizontal, Look.space6)
          .padding(.bottom, Look.space5)
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .frame(width: 720, height: 600)
    .onExitCommand { dismiss() }
  }
}

/// Who each part of this screen, and of the class's report, came from (features/reporting/web/SourcesSheet.tsx).
struct SourcesSheet: View {
  let model: WriteCommentsModel
  let place: Rules.CommentPlace
  @State private var shown: Rules.SourcesDrawn?

  var body: some View {
    DoneSheet(title: Labels.sources) {
      if let shown {
        list(Labels.onThisScreen, shown.screen)
        list(shown.onReport, shown.printed)
        if !shown.leftOff.isEmpty { line(Labels.notOnReport, shown.leftOff) }
        line(Labels.neverPrinted, Labels.neverPrintedWhat)
      }
    }
    .task {
      let report = model.page?.reports.first { $0.number == place.report }?.name ?? ""
      shown = (try? await model.rules.readSources(place, report: report)) ?? nil
    }
  }

  private func list(_ title: String, _ sources: [Rules.Source]) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(title)
        .font(.system(size: Look.textBase, weight: .semibold))
        .accessibilityAddTraits(.isHeader)
        .accessibilityHeading(.h3)
        .padding(.top, Look.space2)
        .padding(.bottom, Look.space1)
      VStack(spacing: 0) {
        ForEach(sources, id: \.part) { source in
          if source.part != sources.first?.part { Look.dividerSubtle.frame(height: 1) }
          HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
            line(source.part, source.from, isInList: true)
            WordChip(source.who.rawValue, source.who.rawValue == "You" ? .own : .plain)
          }
          .padding(.trailing, Look.space3)
        }
      }
      .background(Look.bg, in: .rect(cornerRadius: 10))
    }
  }

  private func line(_ part: String, _ words: String, isInList: Bool = false) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
      Text(part).bold().frame(width: 140, alignment: .leading)
      Text(words).fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .font(.system(size: Look.textSm))
    .padding(.vertical, Look.space2)
    .padding(.leading, Look.space3)
    .padding(.trailing, isInList ? 0 : Look.space3)
  }
}

/// Two comments that are too alike, side by side, with the shared sentences marked.
struct BothSheet: View {
  let model: WriteCommentsModel
  let place: Rules.CommentPlace
  @State private var both: Rules.BothDrawn?

  var body: some View {
    DoneSheet(title: Labels.bothComments) {
      if let both {
        Text(both.words).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        HStack(alignment: .top, spacing: Look.space4) {
          ForEach(both.sides, id: \.name) { side in
            VStack(alignment: .leading, spacing: Look.space2) {
              HStack {
                PartTitle(side.name, size: Look.textMd, level: .h3)
                Spacer()
                Text(side.grade)
              }
              Text(marked(side.sentences)).lineSpacing(5).fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
          }
        }
      }
    }
    .task { both = (try? await model.rules.readBoth(place)) ?? nil }
  }

  private func marked(_ sentences: [Rules.SentenceBeside]) -> AttributedString {
    sentences.reduce(into: AttributedString()) { all, one in
      var words = AttributedString(one.text)
      if one.isShared { (words.backgroundColor, words.foregroundColor) = (Look.score2Bg, Look.score2Text) }
      all += words + AttributedString(" ")
    }
  }
}

/// Suggested for Your Bank. Nothing is kept unless Keep is pressed. Closed any way but Done, it comes back later
/// (features/reporting/web/ReviewSheet.tsx).
struct ReviewSheet: View {
  let model: WriteCommentsModel
  let report: Double
  @State private var shown: Rules.ReviewDrawn?
  @State private var isEnded = false
  /// The suggestion whose Keep has the keyboard, or "done".
  @FocusState private var on: String?
  @Environment(\.shutsBox) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      BoxTitle(Labels.suggested)
      if let shown {
        Text(shown.about).foregroundStyle(Look.text2)
        Text(Labels.suggestedWhat).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space3) {
            ForEach(shown.shown, id: \.key, content: suggestion)
            if !shown.leftOut.isEmpty {
              PartTitle(shown.leftOutHead, size: Look.textSm, level: .h3)
              ForEach(shown.leftOut, id: \.self) { Text($0).foregroundStyle(Look.text2) }
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        HStack {
          Text(shown.tally).foregroundStyle(Look.text2)
          Spacer()
          Button(Labels.later) { end(isDone: false) }.help(Labels.laterTip)
          Button(Labels.done) { end(isDone: true) }.buttonStyle(.main).help(Labels.doneTip)
            .focused($on, equals: "done")
        }
      }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .padding(.horizontal, Look.space6)
    .padding(.top, Look.space4)
    .padding(.bottom, Look.space5)
    .frame(width: 720, height: 560)
    .onExitCommand { end(isDone: false) }
    .onDisappear { if !isEnded { finish(isDone: false) } }
    .task(id: model.desk.version) {
      shown = try? await model.rules.readReviewSheet(model.classId, report: report)
    }
    // The next moves up, and the keyboard with it.
    .onChange(of: shown?.shown.map(\.key)) { on = shown?.shown.first?.key ?? "done" }
  }

  private func suggestion(_ one: Rules.SuggestionDrawn) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(one.from).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      Text(one.text).font(.system(size: Look.textMd))
      if !one.blanks.isEmpty { Text("\(Labels.forOthers) \(one.blanks)").foregroundStyle(Look.text2) }
      HStack {
        Text(one.offered).foregroundStyle(Look.text2)
        Spacer()
        Button(Labels.skip) { answer(one.key, isKept: false) }
        Button(Labels.keep) { answer(one.key, isKept: true) }.buttonStyle(.main)
          .focused($on, equals: one.key)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space3)
    .background(Look.bg, in: .rect(cornerRadius: 10))
  }

  private func answer(_ key: String, isKept: Bool) {
    Task { try? await model.rules.reviewAnswered(model.classId, report: report, key: key, isKept: isKept) }
  }

  private func end(isDone: Bool) {
    finish(isDone: isDone)
    dismiss()
  }

  private func finish(isDone: Bool) {
    isEnded = true
    Task { try? await model.rules.reviewEnded(model.classId, report: report, isDone: isDone) }
  }
}
