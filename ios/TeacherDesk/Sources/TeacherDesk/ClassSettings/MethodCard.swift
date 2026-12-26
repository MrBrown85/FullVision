import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// How each competency's proficiency comes from a student's scores (features/class-settings/web/MethodCard.tsx).
struct MethodCard: View {
  let model: GradingModel
  let tab: Rules.GradingTab
  /// The words follow the slider; letting it go saves.
  @State private var sliding: Double?
  @State private var rule = ""

  var body: some View {
    let newer = sliding ?? tab.newer
    SettingsCard(title: Labels.competencyProficiency) {
      Hint(Labels.aboutCompetencyProficiency)
      if !tab.methodNote.isEmpty { Hint(tab.methodNote) }
      methods
      if tab.method == .decayingAvg { slider(newer) }
      VStack(alignment: .leading, spacing: 5) {
        Text(tab.ruleTitle).font(.system(size: Look.textSm, weight: .semibold))
        Text(rule)
        if !tab.limitNote.isEmpty { Text(tab.limitNote) }
        Hint(Labels.everyMethod)
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
      SettingsChoice(name: Labels.recentLimit, hint: tab.limitHint) {
        HousePicker(Labels.recentLimit, selection: limit) { ForEach(tab.limits) { Text($0.name).tag($0.id) } }
          .labelsHidden()
          .fixedSize()
          .disabled(tab.method == .mostRecent)
      }
      .opacity(tab.method == .mostRecent ? 0.6 : 1)
      if tab.courses.count > 1 {
        SettingsChoice(name: Labels.coursesEqual, hint: tab.coursesHint) {
          Toggle(Labels.coursesEqual, isOn: equal).toggleStyle(.houseSwitch).labelsHidden()
        }
      }
    }
    .disabled(!tab.canChange)
    .task(id: RuleAsked(method: tab.method, newer: newer)) {
      if let words = try? await model.desk.door.rules.methodRule(tab.method, newer: newer) { rule = words }
    }
  }

  private struct RuleAsked: Equatable {
    let method: Door.Method
    let newer: Double
  }

  private var methods: some View {
    VStack(spacing: 0) {
      HStack {
        Text(Labels.calculationMethod).fontWeight(.semibold)
        Spacer(minLength: Look.space2)
        Hint(tab.examples)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      ForEach(tab.methods) { method in
        Divider()
        line(method, isOn: method.id == tab.method)
      }
    }
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.dividerSubtle) }
  }

  private func line(_ method: Rules.MethodLine, isOn: Bool) -> some View {
    Button {
      if !isOn { choose(Door.SetupChange(method: method.id, newer: nil, recent: nil, areCoursesEqual: nil)) }
    } label: {
      HStack(spacing: Look.space3) {
        Image(systemName: isOn ? "largecircle.fill.circle" : "circle")
          .foregroundStyle(isOn ? Look.active : Look.text3)
        VStack(alignment: .leading, spacing: 1) {
          Text(method.name).font(.system(size: Look.textMd, weight: .semibold))
          Hint(method.about)
        }
        Spacer(minLength: 0)
        Text(method.makes).font(.system(size: Look.textLg, weight: .bold)).monospacedDigit()
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .background(isOn ? Look.activeLight : .clear)
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }

  private func slider(_ newer: Double) -> some View {
    HStack(spacing: Look.space3) {
      Text(Labels.newerCounts).fontWeight(.semibold)
      Slider(
        value: Binding {
          newer
        } set: {
          sliding = $0.rounded()
        }, in: 10...95
      ) { isSliding in
        guard !isSliding else { return }
        settle()
      }
      .accessibilityLabel(Labels.newerCounts)
      Text("\(Int(newer))%").monospacedDigit()
    }
  }

  private func settle() {
    guard let to = sliding else { return }
    Task {
      if to != tab.newer {
        await model.choose(Door.SetupChange(method: nil, newer: to, recent: nil, areCoursesEqual: nil))
      }
      sliding = nil
    }
  }

  private var limit: Binding<String> {
    Binding {
      tab.recent.map { String(Int($0)) } ?? "all"
    } set: {
      choose(Door.SetupChange(method: nil, newer: nil, recent: .some(Double($0)), areCoursesEqual: nil))
    }
  }

  private var equal: Binding<Bool> {
    Binding {
      tab.areCoursesEqual
    } set: {
      choose(Door.SetupChange(method: nil, newer: nil, recent: nil, areCoursesEqual: $0))
    }
  }

  private func choose(_ change: Door.SetupChange) { Task { await model.choose(change) } }
}
