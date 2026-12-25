import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The student's step on each Core Competency, term by term. Theirs, and never a grade
/// (features/student/web/CoreSelf.tsx).
struct CoreSelfPart: View {
  let core: Rules.CoreSelfShown
  let model: StudentModel

  private static let step: CGFloat = 104
  private static let work: CGFloat = 264

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(alignment: .top, spacing: Look.space4) {
        VStack(alignment: .leading, spacing: 2) {
          PartTitle(Labels.coreCompetencies, level: .h3)
          Text("\(model.name)’s self-assessment, as BC reporting asks each term. \(core.status)")
            .foregroundStyle(Look.text2)
            .fixedSize(horizontal: false, vertical: true)
        }
        Spacer(minLength: 0)
        if !core.terms.isEmpty { terms }
      }
      Sideways(least: 860) { table }
        .boxed()
    }
  }

  private var terms: some View {
    Segments(
      Labels.term,
      selection: Binding {
        core.term ?? 0
      } set: { number in
        model.visit.selfTyped = nil
        model.visit.term = number
      }
    ) {
      ForEach(core.terms, id: \.number) { Text($0.name).tag($0.number) }
    }
    .labelsHidden()
    .fixedSize()
  }

  private var table: some View {
    VStack(alignment: .leading, spacing: 0) {
      line {
        Text(Labels.coreCompetency)
      } step: {
        Text(SelfSteps.names[$0])
      } work: {
        Text(Labels.workToPointTo)
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.text2)
      .background(Look.bg)
      ForEach(core.rows) { row in
        Look.border.frame(height: 1)
        self.row(row)
      }
    }
    .font(.system(size: Look.textBase))
  }

  private func line(
    @ViewBuilder _ name: () -> some View, @ViewBuilder step: @escaping (Int) -> some View,
    @ViewBuilder work: () -> some View
  ) -> some View {
    HStack(spacing: Look.space3) {
      name().frame(maxWidth: .infinity, alignment: .leading)
      ForEach(SelfSteps.names.indices, id: \.self) { step($0).frame(width: Self.step) }
      work().frame(width: Self.work, alignment: .leading)
    }
    .padding(Look.space3)
  }

  @ViewBuilder private func row(_ row: Rules.CoreSelfRow) -> some View {
    let isOpen = model.visit.selfTyped?.core == row.id
    line {
      VStack(alignment: .leading, spacing: 0) {
        Text(row.name).bold()
        Text(row.group).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
    } step: {
      chosen(row, $0 + 1)
    } work: {
      HStack(spacing: Look.space2) {
        Text(row.tagged).fixedSize()
        if !isOpen {
          let words = row.answers.isEmpty ? Labels.newSelfAssessment : Labels.edit
          Button(words) { model.visit.selfTyped = SelfTyped(core: row.id, start: row.start, said: row.start) }
            .buttonStyle(ChipButton())
            .accessibilityLabel("\(words): \(row.name)")
        }
      }
    }
    if row.answers.contains(where: { !$0.words.isEmpty || !$0.goal.isEmpty || $0.by == .student }) {
      HStack(alignment: .top, spacing: Look.space5) {
        ForEach(row.answers, id: \.by) { said($0) }
      }
      .padding([.horizontal, .bottom], Look.space3)
    }
    if isOpen {
      SelfBox(row: row, term: core.term, model: model).padding([.horizontal, .bottom], Look.space3)
    }
  }

  /// The student's step, under their name. Where the teacher entered another beside what they sent, that one says Set by you.
  private func chosen(_ row: Rules.CoreSelfRow, _ step: Int) -> some View {
    let those = row.answers.filter { Int($0.step) == step }
    // One view whatever it holds: the table gives each a column.
    return HStack(spacing: Look.space1) {
      if those.isEmpty {
        Circle().fill(Look.segTrack).frame(width: 8, height: 8).accessibilityHidden(true)
      }
      ForEach(those, id: \.by) { answer in
        let isYours = answer.by == .teacher && row.answers.count > 1
        let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
        Text(isYours ? Labels.setByYou : model.name)
          .font(.system(size: Look.textSm, weight: .bold))
          .foregroundStyle(isYours ? Look.text : Look.surface)
          .lineLimit(1)
          .padding(.horizontal, 10)
          .padding(.vertical, Look.space1)
          .background(isYours ? .clear : Look.text, in: shape)
          .overlay { shape.strokeBorder(Look.text) }
          .accessibilityLabel(
            isYours
              ? "\(SelfSteps.names[step - 1]), \(Labels.setByYou)" : "\(model.name) chose \(SelfSteps.names[step - 1])")
      }
    }
  }

  private func said(_ answer: Rules.CoreAnswer) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: Look.space2) {
        let isStudent = answer.by == .student
        Whose(words: isStudent ? "From \(model.name)" : Labels.setByYou, isYou: !isStudent)
        Text(answer.day).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      if !answer.words.isEmpty { Bubble(words: answer.words) }
      if !answer.goal.isEmpty {
        Text("\(Text("\(Labels.goal):").bold()) \(answer.goal)").fixedSize(horizontal: false, vertical: true)
      }
    }
  }
}

/// What the teacher enters for the student in one term.
private struct SelfBox: View {
  let row: Rules.CoreSelfRow
  let term: Double?
  let model: StudentModel
  @FocusState private var isIn: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      label("\(model.name)’s step on \(row.name)")
      HStack(spacing: 6) {
        ForEach(SelfSteps.names.indices, id: \.self) { at in
          Toggle(
            SelfSteps.names[at],
            isOn: Binding {
              model.visit.selfTyped?.said.step == Double(at + 1)
            } set: { _ in
              model.visit.selfTyped?.said.step = Double(at + 1)
            }
          )
          .toggleStyle(StepPill())
        }
      }
      label("In \(model.name)’s words")
      field("In \(model.name)’s words", "What \(model.name) says about this", \.words).lineLimit(3...8).focused($isIn)
      label("\(model.name)’s goal")
      field("\(model.name)’s goal", "What \(model.name) will work on", \.goal).lineLimit(1...4)
      HStack(spacing: Look.space2) {
        Button(Labels.save) { save(model.visit.selfTyped?.said) }.buttonStyle(.main)
        Button(Shared.cancel) { model.visit.selfTyped = nil }
        if row.canClear { Button(Labels.clear) { save(nil) } }
      }
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
    .onExitCommand { model.visit.selfTyped = nil }
    .onAppear { isIn = true }
  }

  private func label(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
  }

  private func save(_ said: Door.SelfSaid?) { Task { await model.saveSelf(row.id, term: term, said) } }

  private func field(_ name: String, _ hint: String, _ part: WritableKeyPath<Door.SelfSaid, String>) -> some View {
    TextField(
      name,
      text: Binding {
        model.visit.selfTyped?.said[keyPath: part] ?? ""
      } set: { words in
        if words != model.visit.selfTyped?.said[keyPath: part] { model.visit.selfTyped?.said[keyPath: part] = words }
      }, prompt: Text(hint), axis: .vertical
    )
    .labelsHidden()
    .textFieldStyle(.house)
  }
}

/// One of the four steps, to pick.
private struct StepPill: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    let isOn = configuration.isOn
    Button {
      configuration.isOn.toggle()
    } label: {
      configuration.label
        .font(.system(size: Look.textSm, weight: isOn ? .semibold : .regular))
        .foregroundStyle(isOn ? Look.link : Look.text)
        .padding(.horizontal, 14)
        .padding(.vertical, 6)
        .background(isOn ? Look.activeLight : Look.surface, in: .capsule)
        .overlay { Capsule().strokeBorder(isOn ? Look.active : Look.border) }
        .contentShape(.capsule)
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isOn ? [.isToggle, .isSelected] : .isToggle)
  }
}
