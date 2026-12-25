import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// One student's grade and answers. The name stays at the top while the answers scroll (web/StudentPanel.tsx).
struct QuizStudentPart: View {
  let student: Rules.StudentShown
  let model: QuizModel
  @FocusState private var at: QuizBox?
  /// The answer just gone to, which is ringed for a moment.
  @State private var ringed: String?

  var body: some View {
    VStack(spacing: 0) {
      head.padding(.vertical, Look.space3).quizRuled().padding(.horizontal, Look.space5)
      ScrollViewReader { scroll in
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            if !student.lines.isEmpty || student.score != nil {
              QuizGradePart(student: student, model: model, at: $at).padding(.vertical, Look.space4).quizRuled()
            }
            status.padding(.vertical, Look.space3).quizRuled()
            QuizOverall(student: student, model: model, at: $at).padding(.vertical, Look.space3).quizRuled()
            if !student.tryChoices.isEmpty { tries.padding(.top, Look.space4) }
            VStack(alignment: .leading, spacing: 0) {
              ForEach(student.answers) { answer in
                QuizAnswerPart(answer: answer, student: student, model: model, at: $at) { next(after: answer) }
                  .padding(.top, Look.space1)
                  .overlay {
                    RoundedRectangle(cornerRadius: Look.radiusSm)
                      .strokeBorder(Look.active, lineWidth: ringed == answer.id ? 2 : 0)
                  }
                  .id(answer.id)
              }
            }
            .padding(.vertical, Look.space3)
            if !student.why.isEmpty { Text(student.why).padding(.top, Look.space4) }
          }
          .padding(.horizontal, Look.space5)
          .padding(.bottom, Look.space8)
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .onChange(of: model.goingTo, initial: true) { _, to in if let to { go(to, scroll) } }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(student.name)
  }

  /// To an answer that waits, with the keyboard in its points where it has some.
  private func go(_ id: String, _ scroll: ScrollViewProxy) {
    guard let answer = student.answers.first(where: { $0.id == id }) else { return }
    model.goingTo = nil
    scroll.scrollTo(id, anchor: .center)
    ringed = id
    if let points = answer.points { at = model.box(for: answer, points) }
    Task {
      try? await Task.sleep(for: .seconds(2))
      if ringed == id { ringed = nil }
    }
  }

  /// The next box still empty.
  private func next(after answer: Rules.QuizAnswerShown) {
    let empty = student.answers.first { $0.id != answer.id && $0.points?.text.isEmpty == true }
    if let empty, let points = empty.points { at = model.box(for: empty, points) } else { at = nil }
  }

  private var head: some View {
    HStack(alignment: .top, spacing: Look.space3) {
      Wrapping(across: Look.space3, down: Look.space2) {
        Text(student.name).font(.system(size: Look.textLg, weight: .semibold))
          .accessibilityAddTraits(.isHeader).accessibilityHeading(.h2)
        if !student.total.isEmpty { Text(student.total).fontWeight(.semibold).monospacedDigit() }
        ForEach(student.tags, id: \.self) { QuizTag(words: $0) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      Wrapping(across: Look.space2, down: Look.space2) {
        if student.canReopen {
          Button("Reopen for \(student.first)", systemImage: "arrow.uturn.backward") { model.reopen(student.id) }
        }
        QuizTurns(
          previous: Labels.previousStudent, next: Labels.nextStudent,
          back: student.previous.map { id in { model.open(id) } }, on: student.next.map { id in { model.open(id) } })
      }
      .layoutPriority(1)
    }
  }

  private var status: some View {
    Wrapping(across: Look.space3, down: Look.space2) {
      HStack(spacing: 2) {
        ForEach(student.statuses, id: \.id) { choice in
          Toggle(
            choice.name,
            isOn: Binding {
              choice.isOn
            } set: { _ in
              model.pick(status: choice.id, for: student.id)
            }
          )
          .toggleStyle(QuizStatusPress())
        }
      }
      .padding(2)
      .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
      .fixedSize()
      if !student.day.isEmpty {
        Text(Labels.on)
        DayBox(name: "Day \(student.first) writes it", day: student.day, first: student.firstDay) { day in
          model.act(on: student.id) {
            try await $0.quizDayPicked($1, day: day)
            return ""
          }
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.status)
  }

  private var tries: some View {
    Wrapping(across: Look.space3, down: Look.space2) {
      Text(student.tries)
      Segments(
        Labels.tryShown,
        selection: Binding {
          student.tryChoices.first(where: \.isOn)?.id ?? ""
        } set: { id in
          model.go { $0.tryPicked = Double(id) ?? 0 }
        }
      ) { ForEach(student.tryChoices, id: \.id) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      .fixedSize()
    }
  }
}

/// One of the statuses in their one row, raised while it is on. A second press takes it off.
private struct QuizStatusPress: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    let isOn = configuration.isOn
    Button {
      configuration.isOn.toggle()
    } label: {
      configuration.label
        .font(.system(size: Look.textBase, weight: isOn ? .semibold : .medium))
        .foregroundStyle(isOn ? Look.text : Look.text2)
        .padding(.horizontal, Look.space3)
        .frame(height: 28)
        .background { if isOn { RoundedRectangle(cornerRadius: 6).fill(Look.segThumb).shaded(Look.shadowSm) } }
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

/// To the one before, and the next.
struct QuizTurns: View {
  let previous: String
  let next: String
  let back: (() -> Void)?
  let on: (() -> Void)?

  var body: some View {
    HStack(spacing: Look.space2) {
      Button(previous, systemImage: "chevron.left") { back?() }.labelStyle(.iconOnly).disabled(back == nil)
      Button {
        on?()
      } label: {
        Text("\(next) \(Image(systemName: "chevron.right"))")
      }
      .disabled(on == nil)
      .accessibilityLabel(next)
    }
    .fixedSize()
  }
}

extension QuizModel {
  func box(for answer: Rules.QuizAnswerShown, _ points: Rules.QuizPointsBox) -> QuizBox {
    .answer(at(answer.attemptId, answer.id), was(points, isOwn: answer.isChanged || answer.points == nil))
  }

  func was(_ points: Rules.QuizPointsBox, isOwn: Bool = false) -> Rules.QuizBox {
    Rules.QuizBox(text: points.text, worth: points.worth, isOwn: isOwn)
  }
}

/// What the answers come to: saved, or only suggested. Each press saves at once (web/Grade.tsx).
private struct QuizGradePart: View {
  let student: Rules.StudentShown
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(student.lines) { line in
        ViewThatFits(in: .horizontal) {
          HStack(spacing: Look.space4) {
            name(line.name).frame(width: 200, alignment: .leading)
            level(line).frame(width: 440, alignment: .leading)
            evidence(line)
            Spacer(minLength: 0)
          }
          VStack(alignment: .leading, spacing: Look.space1) {
            Wrapping(across: Look.space3, down: Look.space1) {
              name(line.name)
              evidence(line)
            }
            level(line)
          }
        }
      }
      if let score = student.score { points(score) }
      if !student.update.isEmpty {
        Button(student.update, systemImage: "checkmark") {
          model.act(on: student.id) { try await $0.quizUsed($1, competencyId: nil) }
        }
      }
    }
  }

  private func name(_ words: String) -> some View { Text(words).fontWeight(.semibold) }

  @ViewBuilder private func level(_ line: Rules.QuizGradeLine) -> some View {
    if let place = line.assess {
      assess(place)
    } else {
      QuizLevels(label: line.spoken, buttons: line.buttons, isStepped: line.isStepped) { level in
        model.act(on: student.id) {
          if line.id.isEmpty { return try await $0.quizMarkPicked($1, isComplete: level == 3) }
          return try await $0.quizLevelPicked($1, competencyId: Door.CompetencyId(rawValue: line.id), level: level)
        }
      }
    }
  }

  /// Down to the question it waits for.
  private func assess(_ place: Door.QuizPlace) -> some View {
    Button("Assess Question \(Int(place.number))", systemImage: "arrow.down") {
      model.open(student.id, at: place.id.rawValue)
    }
    .buttonStyle(.tinted)
  }

  private func evidence(_ line: Rules.QuizGradeLine) -> some View {
    HStack(spacing: Look.space3) {
      if !line.evidence.isEmpty { Text(line.evidence).monospacedDigit() }
      if line.canStep {
        QuizAct(words: Labels.stepDown, symbol: "arrow.down", spoken: line.spoken) {
          model.step(line, of: student.id, to: line.step - 1)
        }
        .disabled(line.step <= 0)
        QuizAct(words: Labels.stepUp, symbol: "arrow.up", spoken: line.spoken) {
          model.step(line, of: student.id, to: line.step + 1)
        }
        .disabled(line.step >= line.lastStep)
        if line.isStepped {
          QuizAct(words: Labels.useSuggestion, symbol: "arrow.uturn.backward", spoken: line.spoken) {
            model.step(line, of: student.id, to: line.plainStep)
          }
        }
      }
      if !line.now.isEmpty {
        Text(line.now).fontWeight(.bold)
        QuizAct(words: Labels.useIt, symbol: "checkmark", spoken: line.spoken) {
          model.act(on: student.id) {
            try await $0.quizUsed($1, competencyId: Door.CompetencyId(rawValue: line.id))
          }
        }
      }
    }
    .fixedSize()
  }

  /// The one Score of a quiz scored by points, typed or taken as suggested.
  private func points(_ score: Rules.QuizScoreShown) -> some View {
    let box = QuizBox.score(student.id)
    return HStack(spacing: Look.space3) {
      name(Labels.score).frame(width: 200, alignment: .leading)
      TextField(score.spoken, text: model.boxes.binding(to: box, saved: score.text), prompt: Text(verbatim: ""))
        .modifier(QuizNumber(isDashed: !score.isSaved, wide: 64))
        .focused(at, equals: box)
        .onSubmit { model.boxes.leave(box) }
        .onChange(of: at.wrappedValue) { was, _ in if was == box { model.boxes.leave(box) } }
        .accessibilityLabel(
          score.isSaved || score.text.isEmpty ? score.spoken : "\(score.spoken), \(Shared.suggested)")
      Text(score.outOf).monospacedDigit()
      Text(score.percent).monospacedDigit()
      if let place = score.assess { assess(place) }
    }
  }
}
