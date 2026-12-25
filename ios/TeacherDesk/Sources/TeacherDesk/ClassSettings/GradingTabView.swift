import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Grading: how the class shows a grade, how a competency's proficiency and the course % come from the marks, and one
/// student's grade with the settings as they stand (features/class-settings/web/GradingTab.tsx).
struct GradingTabView: View {
  let model: GradingModel
  @State private var copying: CopyStart?

  var body: some View {
    ScrollView {
      if let now = model.now {
        VStack(alignment: .leading, spacing: Look.space4) {
          StyleCards(model: model, now: now, onCopy: { copy(.to, nil) })
          BesideWhereItFits(from: 940, side: 340) {
            VStack(spacing: Look.space4) {
              MethodCard(model: model, tab: now.tab)
              ScaleCard(model: model, now: now, onCopy: { copy(.to, .gradingScale) })
              PercentCard(model: model, now: now, onCopy: { copy(.from, .categories) })
            }
            CheckCard(model: model, style: now.tab.style)
          }
        }
        .padding(.bottom, Look.space5)
      }
    }
    .reads(model.asked) { try await model.read() }
    .task(id: model.checking) { await model.readCheck() }
    .box(item: $copying) { CopySetupSheet(model: CopySetupModel(model.desk, model.classId, $0, model.talk)) }
    .onAppear {
      model.desk.mayLeave = { [weak model] in model?.hold(from: $0) }
      model.desk.holding = model
    }
    .onDisappear {
      model.desk.mayLeave = { _ in }
      if model.desk.holding === model { model.desk.holding = nil }
    }
  }

  /// It waits for what is being changed here: a copy would write over it.
  private func copy(_ way: CopyStart.Way, _ only: Door.SetupPart?) {
    if model.now?.isChanged == true || model.desk.classSettings.terms[model.classId]?.isChanged == true {
      return model.talk.say(Labels.saveEditsFirst)
    }
    Task {
      let others = (try? await model.desk.door.readClassesToCopy(model.classId)) ?? []
      guard !others.isEmpty else { return model.talk.say(Labels.noOtherClasses) }
      model.cancel()
      copying = CopyStart(way: way, only: only, classes: others)
    }
  }
}

private struct StyleCards: View {
  let model: GradingModel
  let now: Rules.GradingNow
  let onCopy: () -> Void

  var body: some View {
    SettingsCard(title: Labels.gradingSystem) {
      Button(Labels.copySetup, action: onCopy)
    } inside: {
      Hint(Labels.aboutGradingSystem)
      HStack(alignment: .top, spacing: Look.space3) {
        ForEach(now.styles) { style in
          let isOn = style.id == now.tab.style
          Button {
            model.choose(style: style.id)
          } label: {
            words(style, isOn)
          }
          .buttonStyle(.bare)
          .accessibilityAddTraits(isOn ? .isSelected : [])
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .disabled(!now.canChange)
      // What it does goes under it where there is no room beside it.
      ViewThatFits(in: .horizontal) {
        HStack(spacing: Look.space3) {
          levels
          Hint(Labels.aboutRubricLevels).fixedSize()
        }
        VStack(alignment: .leading, spacing: Look.space2) {
          HStack(spacing: Look.space3) { levels }
          Hint(Labels.aboutRubricLevels)
        }
      }
    }
  }

  @ViewBuilder private var levels: some View {
    Text(Labels.rubricLevels).fontWeight(.semibold).fixedSize()
    Segments(Labels.rubricLevels, selection: order) {
      ForEach(Array(zip(Door.LevelOrder.allCases, now.orders)), id: \.0) { Text($1).tag($0) }
    }
    .labelsHidden()
    .fixedSize()
    .disabled(!now.canChange)
  }

  private var order: Binding<Door.LevelOrder> {
    Binding {
      now.tab.levels
    } set: {
      model.choose(order: $0)
    }
  }

  private func words(_ style: Rules.StyleCard, _ isOn: Bool) -> some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(style.name).font(.system(size: Look.textMd, weight: .semibold)).foregroundStyle(Look.text)
      Text(style.about)
      Text("\(Labels.studentsSee) \(Text(style.sample).bold().foregroundStyle(Look.text))")
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(isOn ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusSm))
    .overlay {
      RoundedRectangle(cornerRadius: Look.radiusSm)
        .strokeBorder(isOn ? Look.active : Look.border, lineWidth: isOn ? 2 : 1)
    }
    .contentShape(.rect)
  }
}
