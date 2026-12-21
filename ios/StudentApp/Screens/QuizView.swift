import FullVisionKit
import StudentAPI
import SwiftUI

/// A quiz: picked up, answered, checked, sent, or back with its marks (s/quiz-view.ts).
struct QuizView: View {
  let quiz: TakingQuiz
  let top: Piece?
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      Group {
        switch quiz.mode {
        case .loading: ProgressView("Opening your quiz…").frame(maxWidth: .infinity, maxHeight: .infinity)
        case .failed(let again):
          ContentUnavailableView {
            Label("This Quiz Didn’t Open", systemImage: "exclamationmark.bubble")
          } description: {
            Text(quiz.message ?? "")
          } actions: {
            if again {
              Button("Try Again", systemImage: "arrow.clockwise") { Task { await quiz.load() } }.buttonStyle(
                .borderedProminent)
            } else {
              Button("Close") { dismiss() }.buttonStyle(.borderedProminent)
            }
          }
        case .resume: ResumeView(quiz: quiz)
        case .take: TakeView(quiz: quiz)
        case .check: SendCheckView(quiz: quiz)
        case .sent: SentQuizView(quiz: quiz)
        case .closed: ClosedQuizView(quiz: quiz)
        case .returned: if let back = quiz.back { QuizBackView(quiz: quiz, back: back, top: top) }
        }
      }
      .background(Color.page)
      // The bar names the quiz and when it is due, on every screen of it.
      .navigationTitle(quiz.title)
      .navigationSubtitle(quiz.line)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
      }
    }
    .presentationSizing(.page)
    // Answering is not let go of by a swipe: Close keeps the answers, but it should be meant.
    .interactiveDismissDisabled(quiz.mode == .take || quiz.mode == .check)
  }
}

// MARK: Pick Up Where You Left Off

private struct ResumeView: View {
  let quiz: TakingQuiz
  @Environment(Session.self) private var session

  var body: some View {
    let n = quiz.count
    let changed = quiz.changed.count
    Screen {
      Card {
        CardTitle("Pick Up Where You Left Off")
        Text(
          "\(n.done) of \(n.all) answered."
            + (session.demo == nil
              ? " Your answers are kept with your class, so any phone you sign in on with your card has them." : ""))
        if changed > 0 {
          ChangedChip(words: changed == 1 ? "1 Question Changed" : "\(changed) Questions Changed").padding(.top, 10)
        }
      }
    }
    .safeAreaBar(edge: .bottom) {
      Foot {
        BigButton("Continue at Question \(quiz.carryOnAt)", systemImage: "arrow.right", prominent: true) {
          quiz.carryOn()
        }
      }
    }
  }
}

/// A chip over a changed question.
struct ChangedChip: View {
  let words: String

  var body: some View {
    Label(words, systemImage: "exclamationmark.triangle.fill")
      .font(.footnote.weight(.semibold))
      .foregroundStyle(Color(hex: 0x7A5900))
      .padding(.horizontal, 8)
      .padding(.vertical, 4)
      .background(Color(hex: 0xFFF4CC), in: .rect(cornerRadius: 8))
  }
}

/// What a screen keeps at its bottom, in a safeAreaBar: the page fades out above it, so nothing shows through its words.
struct Foot<Content: View>: View {
  @ViewBuilder var content: Content

  var body: some View {
    VStack(spacing: 10) { content }
      .padding(.horizontal, 16)
      .padding(.top, 20)
      .padding(.bottom, 10)
      .frame(maxWidth: 720)
      .frame(maxWidth: .infinity)
      .background {
        VStack(spacing: 0) {
          LinearGradient(colors: [Color.page.opacity(0), Color.page], startPoint: .top, endPoint: .bottom)
            .frame(height: 20)
          Color.page
        }
        .ignoresSafeArea(edges: .bottom)
      }
  }
}

// MARK: Answering

private struct TakeView: View {
  let quiz: TakingQuiz
  @Environment(Session.self) private var session
  @FocusState private var typing: Bool
  @State private var hidden: Set<String> = []

  var body: some View {
    ScrollViewReader { scroller in
      Form {
        ForEach(quiz.questions) { question in
          if let passage = question.passage,
            quiz.questions.first(where: { $0.passage?.id == passage.id })?.id == question.id
          {
            PassageSection(passage: passage, hidden: $hidden)
          }
          QuizQuestionSection(quiz: quiz, question: question, of: quiz.questions.count, typing: $typing)
        }
      }
      .listSectionSpacing(16)
      .contentMargins(.top, 8, for: .scrollContent)
      .scrollContentBackground(.hidden)
      .background(Color.page)
      .scrollDismissesKeyboard(.interactively)
      .task(id: quiz.bringUp) {
        guard let id = quiz.bringUp else { return }
        try? await Task.sleep(for: .milliseconds(350))
        withAnimation { scroller.scrollTo(id, anchor: .top) }
        quiz.bringUp = nil
      }
    }
    .toolbar {
      ToolbarItemGroup(placement: .keyboard) {
        Spacer()
        Button("Done") { typing = false }.fontWeight(.semibold)
      }
    }
    .safeAreaBar(edge: .bottom) { if !typing { bar } }
  }

  private var bar: some View {
    let n = quiz.count
    return Foot {
      if let message = quiz.message {
        Message(text: message).padding(.top, -12).frame(maxWidth: .infinity, alignment: .leading)
      }
      ProgressView(value: Double(n.done), total: Double(max(n.all, 1))) {
        Pair {
          Text("\(n.done) of \(n.all) answered")
        } trailing: {
          Text(quiz.savedLine(demo: session.demo != nil)).multilineTextAlignment(.trailing)
        }
        .font(.footnote).foregroundStyle(Color.ink2)
      }
      .animation(.snappy, value: n.done)
      // Side by side where both fit on one line, else one over the other.
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 10) { buttons(n) }
        VStack(spacing: 10) { buttons(n) }
      }
    }
  }

  @ViewBuilder private func buttons(_ n: Answered) -> some View {
    if !n.unanswered.isEmpty, n.done > 0 {
      Button {
        quiz.nextUnanswered()
      } label: {
        Label("Next Unanswered", systemImage: "arrow.down").fontWeight(.semibold).lineLimit(1).fixedSize()
          .frame(maxWidth: .infinity, minHeight: 28)
      }
      .buttonStyle(.bordered).controlSize(.large)
    }
    Button {
      quiz.askToSend()
    } label: {
      Label(n.all == 1 ? "Submit Answer" : "Submit Answers", systemImage: "paperplane").fontWeight(.semibold).lineLimit(
        1
      )
      .fixedSize()
      .frame(maxWidth: .infinity, minHeight: 28)
    }
    .buttonStyle(.borderedProminent).controlSize(.large)
  }
}

/// A reading that questions after it are about: Hide Passage and Show Passage.
private struct PassageSection: View {
  let passage: QuizItemQuestion.Passage
  @Binding var hidden: Set<String>

  var body: some View {
    let shut = hidden.contains(passage.id)
    Section {
      Pair {
        Label(passage.title, systemImage: "text.book.closed").font(.headline).accessibilityAddTraits(.isHeader)
      } trailing: {
        Button(shut ? "Show Passage" : "Hide Passage") {
          withAnimation { if shut { hidden.remove(passage.id) } else { hidden.insert(passage.id) } }
        }
        .buttonStyle(.borderless).font(.subheadline.weight(.semibold))
      }
      if !shut { Text(passage.text).textSelection(.enabled) }
    }
    .listRowBackground(Color.said)
    .listRowSeparator(.hidden)
  }
}

// MARK: Submit Answers?

private struct SendCheckView: View {
  let quiz: TakingQuiz

  var body: some View {
    let n = quiz.count
    let left = n.unanswered.count
    Screen {
      Text(left > 0 ? "Submit Answers?" : "Ready to Submit").font(.title.bold()).accessibilityAddTraits(.isHeader)
      Card {
        if left > 0 {
          Text(left == 1 ? "1 Question Not Answered" : "\(left) Questions Not Answered").fontWeight(.semibold)
          LazyVGrid(columns: [GridItem(.adaptive(minimum: 52), spacing: 8)], spacing: 8) {
            ForEach(n.unanswered, id: \.self) { at in
              Button {
                quiz.goBack(to: at)
              } label: {
                Text("\(at)").fontWeight(.semibold).monospacedDigit().frame(maxWidth: .infinity, minHeight: 32)
              }
              .buttonStyle(.bordered)
              .accessibilityLabel("Question \(at)")
            }
          }
          .padding(.top, 10)
        } else {
          Label(
            n.all == 1 ? "Your question is answered." : "Every question is answered.",
            systemImage: "checkmark.circle.fill"
          )
          .fontWeight(.semibold)
        }
        Text(quiz.triesNote).foregroundStyle(Color.ink2).padding(.top, 12)
      }
    }
    .safeAreaBar(edge: .bottom) {
      Foot {
        if let message = quiz.message {
          Message(text: message).padding(.top, -12).frame(maxWidth: .infinity, alignment: .leading)
        }
        if left > 0 {
          BigButton("Return to Quiz", systemImage: "arrow.uturn.backward", prominent: true) {
            quiz.goBack(to: n.unanswered.first)
          }
          BigButton("Submit Anyway", systemImage: "paperplane", busy: quiz.busy) { Task { await quiz.send() } }
        } else {
          BigButton(
            n.all == 1 ? "Submit Answer" : "Submit Answers", systemImage: "paperplane", prominent: true, busy: quiz.busy
          ) {
            Task { await quiz.send() }
          }
          BigButton("Return to Quiz", systemImage: "arrow.uturn.backward") { quiz.goBack() }
        }
      }
    }
  }
}

// MARK: Sent, and closed

private struct SentQuizView: View {
  let quiz: TakingQuiz
  @State private var shown = false

  var body: some View {
    let n = quiz.count
    let at =
      Day.moment(quiz.sentAt).map { $0.formatted(.dateTime.month(.abbreviated).day().hour().minute()) + ". " } ?? ""
    Screen {
      Card {
        Label("Submitted", systemImage: "checkmark.circle.fill").font(.title3.bold()).foregroundStyle(LevelLook(3).text)
          .symbolEffect(.bounce, value: shown).accessibilityAddTraits(.isHeader).padding(.bottom, 8)
        VStack(alignment: .leading, spacing: 8) {
          Text(
            at
              + (n.unanswered.isEmpty
                ? (n.all == 1 ? "Your question was answered." : "All \(n.all) questions answered.")
                : "You answered \(n.done) of \(n.all) questions.") + " Your teacher returns it with your result.")
          if quiz.closed { Text(quiz.closedOn.map { "This quiz closed on \($0)." } ?? "This quiz is closed.") }
          if quiz.canTryAgain {
            Text(
              (quiz.tries == 0 ? "This quiz lets you try again." : "This quiz allows \(quiz.tries) tries.")
                + " A new try starts with no answers.")
          }
          if let message = quiz.message { Message(text: message) }
        }
      }
      YourAnswers(quiz: quiz)
    }
    .sensoryFeedback(.success, trigger: shown)
    .onAppear { shown = true }
    .safeAreaBar(edge: .bottom) {
      if quiz.canTryAgain {
        Foot {
          BigButton(
            quiz.triesLeft.map { "Retake Quiz (\($0) Left)" } ?? "Retake Quiz", systemImage: "arrow.clockwise",
            prominent: true, busy: quiz.busy
          ) {
            Task { await quiz.tryAgainQuiz() }
          }
        }
      }
    }
  }
}

private struct ClosedQuizView: View {
  let quiz: TakingQuiz

  var body: some View {
    let n = quiz.count
    Screen {
      Card {
        Label(quiz.closedOn.map { "This Quiz Closed on \($0)" } ?? "This Quiz Is Closed", systemImage: "lock.fill")
          .font(.title3.bold()).accessibilityAddTraits(.isHeader).padding(.bottom, 8)
        Text(
          n.done > 0
            ? "You answered \(n.done) of \(n.all) before it closed, and they are saved. Ask your teacher to reopen it so you can finish and send."
            : quiz.tryNumber > 0
              ? "You didn’t answer any questions before it closed. Ask your teacher to reopen it."
              : "You didn’t start it before it closed. Ask your teacher to reopen it.")
        if let message = quiz.message { Message(text: message) }
      }
      if quiz.tryNumber > 0 { YourAnswers(quiz: quiz) }
    }
  }
}

/// The answers of a try that is sent or closed, read only.
private struct YourAnswers: View {
  let quiz: TakingQuiz

  var body: some View {
    if !quiz.questions.isEmpty {
      Card {
        CardTitle("Your Answers")
        ForEach(Array(quiz.questions.enumerated()), id: \.element.id) { at, question in
          if at > 0 { Divider().padding(.vertical, 10) }
          let said = question.words(quiz.answer(question))
          VStack(alignment: .leading, spacing: 4) {
            Text("\(at + 1). \(question.prompt)").font(.subheadline).foregroundStyle(Color.ink2)
            Text(said.isEmpty ? "Not Answered" : said).fontWeight(said.isEmpty ? .regular : .semibold)
              .foregroundStyle(said.isEmpty ? Color.ink2 : Color.ink)
          }
          .accessibilityElement(children: .combine)
        }
      }
    }
  }
}
