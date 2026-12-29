import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// Another try that has come in: what was asked, the student's note, and once it is graded, Before and After
/// (features/grader/web/RevisionCard.tsx).
struct RevisionCard: View {
  let revision: Rules.GraderRevision

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(revision.title).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      if !revision.asked.isEmpty { SaidBy(by: Labels.youAsked, words: revision.asked) }
      if !revision.note.isEmpty { SaidBy(by: revision.noteBy, words: revision.note) }
      if let result = revision.result {
        Text(Labels.beforeAfter).font(.system(size: Look.textBase, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Grid(alignment: .leadingFirstTextBaseline, horizontalSpacing: Look.space4, verticalSpacing: Look.space1) {
          ForEach(revision.rows, id: \.self) { line($0.name, $0.before, $0.after) }
          line(Labels.result, result.before, result.after, isDraft: result.isDraft).fontWeight(.semibold)
        }
        .font(.system(size: Look.textBase))
      }
    }
    .modifier(OnCard())
    .accessibilityElement(children: .contain)
    .accessibilityLabel(revision.title)
  }

  private func line(_ name: String, _ before: String, _ after: String, isDraft: Bool = false) -> some View {
    GridRow {
      Text(name)
      Text(before).foregroundStyle(Look.text2)
      HStack(spacing: Look.space2) {
        Text(after)
        if isDraft { DraftMark(words: Labels.draft) }
      }
    }
  }
}

private struct SaidBy: View {
  let by: String
  let words: String

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      if !by.isEmpty { Text(by).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
      Text(words).font(.system(size: Look.textBase)).textSelection(.enabled)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// What the student said about the feedback, with the teacher's answer, which only that student sees
/// (features/grader/web/ReflectionCard.tsx).
struct ReflectionCard: View {
  let said: Rules.GraderReflection
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding
  @State private var isSending = false
  /// Why an answer didn't go, or the observation wasn't kept.
  @State private var problem = ""

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(alignment: .firstTextBaseline) {
        Text(said.title).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Spacer(minLength: Look.space3)
        Text(said.when).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      Chip(
        words: said.sense, ink: said.isUnsure ? Look.noticeText : Look.okText,
        fill: said.isUnsure ? Look.noticeBg : Look.okBg)
      ForEach(said.lines, id: \.self) { SaidBy(by: $0.by, words: $0.words) }
      if let answer = said.answer { answerBox(answer) }
      if !said.keeps.isEmpty { Button(said.keeps, action: keep).buttonStyle(.tinted).disabled(said.isKept) }
      if !problem.isEmpty { Text(problem).font(.system(size: Look.textSm)).foregroundStyle(Look.danger) }
    }
    .modifier(OnCard())
    .spoken(problem)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(said.title)
  }

  private var box: Grader.Box { .answer(said.id) }

  @ViewBuilder private func answerBox(_ answer: Rules.AnswerBox) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(answer.label).font(.system(size: Look.textSm, weight: .semibold)).accessibilityHidden(true)
      CommentBox(grader: grader, focus: focus, box: box, placeholder: "", spoken: answer.label, lines: 3...8)
        .disabled(isSending)
      HStack(spacing: Look.space3) {
        Button(isSending ? Labels.sending : Labels.sendAnswer, action: send).disabled(isSending)
        Text(answer.who).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
    }
  }

  private func send() {
    let words = grader.text(in: box)
    isSending = true
    Task {
      let answer = try? await grader.rules.answerSent(said.cell.classId, reflectionId: said.id, answer: words)
      isSending = false
      problem = answer ?? ""
      if answer == "" { grader.answers[said.id] = nil }
    }
  }

  private func keep() {
    Task { problem = (try? await grader.rules.reflectionKept(said.cell)) ?? "" }
  }
}

/// One line for the student's report, closed until it is wanted, and open for a student who has one
/// (features/grader/web/ReportNote.tsx).
struct ReportNoteLine: View {
  let note: Door.ReportNote
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding
  @State private var isOpen: Bool
  @State private var reads: Door.NoteRead?

  private struct Asked: Equatable {
    let version: Int
    let text: String
  }

  init(note: Door.ReportNote, grader: Grader, focus: FocusState<Grader.Focus?>.Binding) {
    (self.note, self.grader, self.focus) = (note, grader, focus)
    _isOpen = State(initialValue: !note.text.isEmpty)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(spacing: Look.space2) {
        Image(systemName: "arrowtriangle.right.fill").font(.system(size: 8)).rotationEffect(.degrees(isOpen ? 90 : 0))
        Text(Labels.reportNote).fontWeight(.semibold)
        Text(Labels.optional).foregroundStyle(Look.text2)
      }
      .font(.system(size: Look.textSm))
      .accessibilityHidden(true)
      .overlay { FoldButton(name: Labels.reportNote, isOpen: isOpen) { isOpen.toggle() } }
      if isOpen {
        CommentBox(
          grader: grader, focus: focus, box: .reportNote, placeholder: "", spoken: Labels.reportNote, lines: 1...1
        )
        .disabled(note.isOff)
        .help(note.isOff ? Labels.reportNoteOffTip : Labels.reportNoteTip)
        // The sentence the note makes, as it is typed, or how to start it so it is used.
        VStack(alignment: .leading, spacing: 2) {
          if let reads {
            Text("\(Labels.noteReads) “\(reads.sentence)”").foregroundStyle(Look.text2)
            if !reads.isUsed { Text(Labels.noteUnused).foregroundStyle(Look.score2Text) }
          }
        }
        .font(.system(size: Look.textSm))
        .fixedSize(horizontal: false, vertical: true)
        .task(id: Asked(version: grader.desk.version, text: grader.text(in: .reportNote))) { await read() }
      }
    }
    .padding(.vertical, -Look.space1)
    .modifier(OnCard())
  }

  private func read() async {
    let door = grader.desk.door
    // It loads the first time only.
    try? await door.loadCommentEngine()
    let now = try? await door.rules.noteReadOf(grader.shown.cell, note: grader.text(in: .reportNote))
    if !Task.isCancelled { reads = now ?? nil }
  }
}
