import FullVisionKit
import StudentAPI
import SwiftUI

/// A quiz back from the teacher: the page's result and comment, the total, and each answer marked with a word and a
/// mark, never colour alone. The right answer, others accepted and why show only where the quiz shows them
/// (s/quiz-view.ts, returnedHtml).
struct QuizBackView: View {
  let quiz: TakingQuiz
  let back: QuizBack
  let top: Piece?
  @State private var drafts = FixDrafts()

  var body: some View {
    ScrollViewReader { scroller in
      Screen {
        VStack(alignment: .leading, spacing: 2) {
          Text(quiz.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
          if !quiz.line.isEmpty { Text(quiz.line).font(.subheadline).foregroundStyle(Color.ink2) }
        }
        if let top {
          if !top.result.feedbackOnly { ResultCard(piece: top) }
          if !top.result.comment.isEmpty { Said(text: top.result.comment) }
        }
        if let total = back.total {
          Card {
            Text("Your Total").font(.subheadline.weight(.semibold))
            Text("\(QuizNumber.figure(total.earned, places: 2)) of \(QuizNumber.figure(total.possible, places: 2))")
              .font(.title.bold())
          }
          .accessibilityElement(children: .combine)
        }
        if back.shows == "grade" {
          Text("Your teacher shows your result and comment for this quiz.")
        } else {
          if let missed = back.firstMissed {
            Button("Look Again at Question \(missed)", systemImage: "arrow.down") {
              withAnimation { scroller.scrollTo(back.questions[missed - 1].id, anchor: .top) }
            }
            .fontWeight(.semibold)
          }
          if !back.questions.isEmpty { answers }
        }
      }
    }
  }

  private var answers: some View {
    Card {
      CardTitle("Your Answers")
      VStack(alignment: .leading, spacing: 10) {
        if back.wait {
          Label(
            "You’ll see " + (back.shows == "answers" ? "which were right, and the right answers," : "which were right")
              + " once everyone has written it.", systemImage: "clock")
        }
        if back.fixesSent {
          Text(back.shows == "answers" ? "Fixes sent. The right answers are below." : "Fixes sent.")
        } else if back.toFix > 0 {
          Text(
            "Fix the \(back.toFix == 1 ? "one" : String(back.toFix)) you got wrong and say what went wrong."
              + (back.pointsBack == "half" ? " A right fix earns half the points back." : "")
              + (back.pointsBack == "all" ? " A right fix earns all the points back." : ""))
        }
      }
      .padding(.bottom, back.wait || back.fixesSent || back.toFix > 0 ? 6 : 0)
      ForEach(Array(back.questions.enumerated()), id: \.element.id) { at, one in
        if let passage = one.question.passage,
          back.questions.first(where: { $0.question.passage?.id == passage.id })?.id == one.id
        {
          DisclosureGroup(passage.title) { Text(passage.text).padding(.top, 6) }
            .fontWeight(.semibold).padding(12).background(Color.said, in: .rect(cornerRadius: 12)).padding(.top, 10)
        }
        if at > 0 { Divider().padding(.vertical, 12) }
        MarkedAnswer(one: one, quiz: quiz).id(one.id)
        if back.toFix > 0 || one.fix != nil { FixIt(one: one, drafts: drafts).padding(.top, 8) }
      }
      if back.toFix > 0 { FixFoot(quiz: quiz, back: back, drafts: drafts) }
    }
  }
}

private struct MarkedAnswer: View {
  let one: QuizBack.Asked
  let quiz: TakingQuiz

  var body: some View {
    let q = one.question
    let said = q.words(one.yours)
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        if let mark { Image(systemName: mark.icon).foregroundStyle(mark.colour).accessibilityHidden(true) }
        Text("Question \(q.number)" + (mark.map { " · " + $0.word } ?? "")).font(.subheadline.weight(.bold))
      }
      Text(q.prompt)
      if let picture = q.picture { QuizPicture(id: picture, quiz: quiz.id, home: quiz.home) }
      Text(
        said.isEmpty
          ? "You didn’t answer this question."
          : (q.kind == .choice || q.kind == .trueFalse ? "You chose: " : "Your answer: ") + said
      )
      .fontWeight(.semibold)
      if one.result != "right" {
        let right = q.words(one.answer)
        if !right.isEmpty { Text("Right Answer: " + right) }
        let also = one.accepted.map { q.words($0) }.filter { !$0.isEmpty }
        if !also.isEmpty { Text("Also accepted: " + also.joined(separator: "; ")) }
        if !one.why.isEmpty { Text(one.why).foregroundStyle(Color.ink2) }
      }
      if one.level > 0 { LevelLine(level: one.level, words: q.levels[one.level - 1]) }
      if !one.note.isEmpty {
        VStack(alignment: .leading, spacing: 4) {
          Text("From Your Teacher").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
          Said(text: one.note)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var mark: Mark? {
    switch one.result {
    case "right": Mark("Right", "checkmark.circle.fill", LevelLook(3).line)
    case "partly": Mark("Partly Right", "circle.lefthalf.filled", LevelLook(2).line)
    case "wrong": Mark("Not Right", "xmark.circle.fill", Color.missing)
    case "waiting": Mark("Not Assessed Yet", "ellipsis.circle", Color.ink2)
    case "out": Mark("Doesn’t Count", "minus.circle", Color.ink2)
    case "level" where one.level > 0: Mark(QuizLevel.name(one.level), "circle.fill", LevelLook(one.level).line)
    default: nil
    }
  }
}

/// How one answer was marked: its words, its symbol and its colour.
private struct Mark {
  let word: String
  let icon: String
  let colour: Color

  init(_ word: String, _ icon: String, _ colour: Color) {
    self.word = word
    self.icon = icon
    self.colour = colour
  }
}
