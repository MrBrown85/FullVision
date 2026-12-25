import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// What students ask, a line each, over the stacks: as many as there is room for, then how many more
/// (features/dashboard/web/Questions.tsx).
struct QuestionLines: View {
  let questions: [Rules.AskedLine]
  let lines: Int
  let more: String
  let page: DashboardModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(questions.prefix(lines), id: \.question) { line in
        Button {
          page.answer(line.question)
        } label: {
          HStack(spacing: Look.space3) {
            Text("\(Text(line.question.student).bold())\(line.asked)").lineLimit(1)
            Spacer(minLength: 0)
            Text(Labels.answer)
              .font(.system(size: Look.textSm))
              .padding(.horizontal, Look.space3)
              .frame(height: 26)
              .background(Look.surface, in: .rect(cornerRadius: 6))
              .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.dividerStrong) }
          }
          .font(.system(size: Look.textBase))
          .padding(.leading, Look.space3)
          .padding(.trailing, Look.space2)
          .frame(height: 40)
          .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
          .contentShape(.rect)
        }
        .buttonStyle(.bare)
        .accessibilityElement(children: .combine)
      }
      if !more.isEmpty, questions.indices.contains(lines) {
        // The first one not shown.
        Way(more) { page.answer(questions[lines].question) }.frame(height: 24)
      }
    }
    .padding(.top, Look.space3)
  }
}

/// The same questions in full, for a class with no Inbox.
struct QuestionsCard: View {
  let questions: [Rules.AskedLine]
  let page: DashboardModel

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        TileTitle(words: Labels.questions)
        Text("\(questions.count)").font(.system(size: Look.textLg, weight: .medium)).foregroundStyle(Look.text3)
      }
      Text(Labels.questionsHint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        .padding(.bottom, Look.space3)
      ForEach(questions, id: \.question) { line in
        HStack(alignment: .top, spacing: Look.space3) {
          Initials(initials: line.question.initials, colour: line.colour)
          VStack(alignment: .leading, spacing: Look.space1) {
            HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
              Text(line.question.student).bold()
              Text(line.about).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            }
            Text(line.question.words).textSelection(.enabled)
            Button(Labels.answerInGrader) { page.answer(line.question) }.padding(.top, Look.space1)
          }
        }
        .font(.system(size: Look.textBase))
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, Look.space3)
        .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
      }
    }
    .padding(.horizontal, Look.space5)
    .padding(.vertical, Look.space4)
    .modifier(Paper(hasEdge: true))
    .accessibilityElement(children: .contain)
  }
}
