import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Override Proficiency, and under it the panel that sets the level (features/student/web/LevelByHand.tsx).
struct LevelByHandPart: View {
  let inside: Rules.OpenCompetency
  let model: StudentModel

  var body: some View {
    let isOpen = model.visit.setting?.id == inside.id
    VStack(alignment: .leading, spacing: Look.space2) {
      Button(inside.byHand.set == nil ? Labels.overrideProficiency : Labels.editOverride) {
        if isOpen { model.visit.setting = nil } else { model.openSetting(inside) }
      }
      if isOpen { LevelPanel(inside: inside, model: model) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct LevelPanel: View {
  let inside: Rules.OpenCompetency
  let model: StudentModel
  @FocusState private var isInReason: Bool

  private var typed: LevelTyped? { model.visit.setting }

  var body: some View {
    let byHand = inside.byHand
    let worked = [byHand.workedOut.text, byHand.workedOut.word].filter { !$0.isEmpty }.joined(separator: " ")
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack {
        PartTitle(Labels.overrideProficiency, size: Look.textMd, level: .h4)
        Spacer()
        Button(action: close) { Image(systemName: "xmark") }
          .buttonStyle(.plain)
          .help(Labels.close)
          .accessibilityLabel(Labels.close)
      }
      Text("\(Labels.calculated) \(Text(worked).bold())")
      VStack(spacing: 2) { ForEach(byHand.choices, id: \.level) { choice($0, worked) } }
      if let problem = typed?.problem, problem != .reason {
        Text(Self.words(problem)).fontWeight(.semibold).foregroundStyle(Look.danger)
      }
      reason
      HStack(spacing: Look.space2) {
        if byHand.set != nil {
          Button(Labels.clearOverride, role: .destructive) { Task { await model.clearLevel(inside.id) } }
            .foregroundStyle(Look.danger)
        }
        Spacer()
        Button(Shared.cancel, action: close)
        Button(Labels.saveOverride) { Task { await save() } }.buttonStyle(.borderedProminent)
      }
    }
    .font(.system(size: Look.textSm))
    .padding(Look.space4)
    .boxed(fill: Look.surface)
    .onExitCommand(perform: close)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.overrideProficiency)
    .spoken(typed?.problem.map(Self.words))
  }

  private static func words(_ problem: Rules.LevelProblem) -> String {
    switch problem {
    case .level: Labels.selectLevel
    case .reason: Labels.reasonRequired
    case .failed: Labels.notSaved
    }
  }

  private func close() { model.visit.setting = nil }

  private func save() async {
    await model.saveLevel()
    if typed?.problem == .reason { isInReason = true }
  }

  /// The chosen one, pressed again, lets go.
  private func choice(_ choice: Door.LevelChoice, _ worked: String) -> some View {
    let isOn = typed?.level == choice.level
    return HStack(spacing: 10) {
      Button {
        model.visit.setting?.level = isOn ? nil : choice.level
        model.visit.setting?.problem = nil
      } label: {
        Text("\(choice.level) \(choice.name)")
          .fontWeight(isOn ? .semibold : .medium)
          .foregroundStyle(isOn ? Look.onMark : Look.text2)
          .frame(width: 118, height: 28)
          .background(isOn ? Look.mark(Double(choice.level)) : .clear, in: .rect(cornerRadius: Look.radiusXs))
          .overlay { if !isOn { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.border) } }
          .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityAddTraits(isOn ? .isSelected : [])
      VStack(alignment: .leading, spacing: 2) {
        Text(choice.meaning).fixedSize(horizontal: false, vertical: true)
        if choice.isWorkedOut {
          Text("\(Labels.calculated) \(worked)").font(.system(size: Look.textXs, weight: .bold)).foregroundStyle(
            Look.text2)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(6)
    .background(choice.isWorkedOut ? Look.bg : .clear, in: .rect(cornerRadius: Look.radiusSm))
  }

  private var reason: some View {
    let isMissing = typed?.problem == .reason
    return VStack(alignment: .leading, spacing: Look.space1) {
      Text(Labels.reasonLabel).fontWeight(.semibold)
      TextField(
        Labels.reasonLabel,
        text: Binding {
          typed?.reason ?? ""
        } set: { words in
          // SwiftUI sets the same words as the box takes the keyboard.
          guard words != typed?.reason else { return }
          model.visit.setting?.reason = words
          if isMissing { model.visit.setting?.problem = nil }
        }, prompt: Text(Labels.reasonHint), axis: .vertical
      )
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .lineLimit(3...8)
      .focused($isInReason)
      .overlay { if isMissing { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.danger) } }
      if isMissing { Text(Labels.reasonRequired).foregroundStyle(Look.danger) }
    }
  }
}
