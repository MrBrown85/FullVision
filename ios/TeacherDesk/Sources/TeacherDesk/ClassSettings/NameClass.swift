import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Step two: the class's name and how it runs, and what is already set, each to change in place
/// (features/class-settings/web/NameClass.tsx).
struct NameClass: View {
  let model: NewClassModel
  let draft: Rules.NewClassDraft
  let now: Rules.NewClassNow
  private enum Row { case competencies, calculation, terms, bands }
  @State private var open: Row?
  @State private var blocks: [Rules.BlockChoice] = []
  @State private var name: String?
  @FocusState private var isNaming: Bool

  var body: some View {
    details
    SettingsCard(title: Labels.showsAs) {
      Picker(Labels.showsAs, selection: set(\.style, shown: now.style)) {
        ForEach(now.styles) { Text($0.name).tag($0.id) }
      }
      .pickerStyle(.segmented).labelsHidden().fixedSize()
      Hint(now.styles.first { $0.id == now.style }?.about ?? "")
    }
    SettingsCard(title: Labels.alreadySet) {
      row(.competencies, Labels.competencies, now.competencies, canChange: !now.isOwn) { competencies }
      row(.calculation, Labels.calculation, now.calculation) { calculation }
      row(.terms, Labels.reportingTerms, now.terms) { terms }
      if now.hasBands { row(.bands, Labels.countsAs, Labels.bcBands) { Hint(Labels.aboutBands) } }
    }
  }

  private var grade: String {
    let draft = model.draft ?? draft
    return draft.typedGrade.isEmpty ? draft.grade : draft.typedGrade
  }

  private var details: some View {
    SettingsCard(title: Labels.nameYourClass) {
      TextField(
        Labels.className,
        text: Binding {
          name ?? now.name
        } set: { typed in
          guard isNaming, typed != name ?? now.name else { return }
          name = typed
          model.change { try await $0.nameNewClass($1, name: typed) }
        }, prompt: Text(Labels.nameExample)
      )
      .labelsHidden().textFieldStyle(.roundedBorder).focused($isNaming)
      .onAppear { isNaming = true }
      .onChange(of: isNaming) { _, isIn in if !isIn { name = nil } }
      if now.name.trimmingCharacters(in: .whitespaces).isEmpty { Hint(Labels.enterName) }
      Text(Labels.block).fontWeight(.medium)
      BlockBox(name: Labels.block, blocks: blocks, block: put(\.block))
      Text(Labels.thisClassRuns).fontWeight(.medium)
      Picker(
        Labels.thisClassRuns,
        selection: Binding {
          draft.part
        } set: { part in
          model.change { try await $0.runNewClass($1, part: part) }
        }
      ) { ForEach(now.parts) { Text($0.name).tag($0.id) } }
      .pickerStyle(.segmented).labelsHidden().fixedSize()
      if now.isOwn {
        Text(Labels.gradeLevel).fontWeight(.medium)
        TextField(
          Labels.gradeLevel,
          // Read as it is asked for: with the grade as last drawn, Return right behind a figure put the old one back.
          text: Binding {
            grade
          } set: { typed in
            guard var next = model.draft, typed != grade else { return }
            next.typedGrade = typed
            if typed.isEmpty { next.grade = "" }
            model.set(next)
          }, prompt: Text(Labels.gradeExample)
        )
        .labelsHidden().textFieldStyle(.roundedBorder).frame(maxWidth: 220)
      }
    }
    .task { blocks = (try? await model.desk.door.rules.blockChoices()) ?? [] }
  }

  private func put<Value: Equatable>(_ part: WritableKeyPath<Rules.NewClassDraft, Value>) -> Binding<Value> {
    Binding {
      model.draft?[keyPath: part] ?? draft[keyPath: part]
    } set: { value in
      guard var next = model.draft, next[keyPath: part] != value else { return }
      next[keyPath: part] = value
      model.set(next)
    }
  }
  /// Null until it is chosen: it follows the grade.
  private func set<Value: Equatable>(_ part: WritableKeyPath<Rules.NewClassDraft, Value?>, shown: Value)
    -> Binding<Value>
  {
    Binding {
      shown
    } set: {
      put(part).wrappedValue = $0
    }
  }

  /// What Create Class sets by itself. Change opens one; Done closes it.
  @ViewBuilder private func row(
    _ id: Row, _ name: String, _ value: String, canChange: Bool = true, @ViewBuilder _ inside: () -> some View
  ) -> some View {
    let isOpen = open == id
    HStack {
      Text(name).fontWeight(.medium).frame(width: 150, alignment: .leading)
      Text(value)
      Spacer(minLength: 0)
      if canChange {
        Button(isOpen ? Labels.done : Labels.change) { open = isOpen ? nil : id }
          .buttonStyle(.link)
          .accessibilityLabel("\(isOpen ? Labels.done : Labels.change): \(name)")
      }
    }
    if isOpen { VStack(alignment: .leading, spacing: Look.space3) { inside() }.padding(.leading, Look.space3) }
    Divider()
  }

  @ViewBuilder private var competencies: some View {
    Hint(Labels.untickOnly)
    ForEach(now.groups, id: \.key) { group in
      if !group.course.isEmpty { Text(group.course).font(.system(size: Look.textMd, weight: .semibold)) }
      if !group.folder.isEmpty {
        HStack(spacing: Look.space2) {
          Text(group.folder).bold()
          Hint(group.count)
          Button(Labels.selectAll) { skip(group.lines.map(\.key), false) }.buttonStyle(.link)
          Button(Labels.clearAll) { skip(group.lines.map(\.key), true) }.buttonStyle(.link)
        }
      }
      ForEach(group.lines, id: \.key) { line in
        Toggle(
          isOn: Binding {
            line.isOn
          } set: {
            skip([line.key], !$0)
          }
        ) {
          HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
            Text(line.code).font(.system(size: Look.textXs, weight: .bold))
            VStack(alignment: .leading, spacing: 0) {
              Text(line.name)
              Hint(line.words)
            }
          }
        }
        .toggleStyle(.checkbox)
      }
    }
  }
  private func skip(_ keys: [String], _ isSkipped: Bool) {
    model.change { try await $0.setSkipped($1, keys: keys, isSkipped: isSkipped) }
  }

  @ViewBuilder private var calculation: some View {
    Picker(Labels.calculationMethod, selection: put(\.method)) {
      ForEach(now.methods) { Text($0.name).tag($0.id) }
    }
    .labelsHidden().fixedSize()
    Hint(now.rule)
    if draft.method == .decayingAvg {
      HStack {
        Text(Labels.newerCounts)
        Slider(
          value: Binding {
            model.draft?.newer ?? draft.newer
          } set: {
            put(\.newer).wrappedValue = $0.rounded()
          }, in: 10...95)
        Text("\(Int(draft.newer))%").monospacedDigit()
      }
      Hint(Labels.higherValues)
    }
  }

  @ViewBuilder private var terms: some View {
    let fields = TermsFields(
      tab: now.termsTab, draft: draft.terms, from: now.termsFrom, change: model.changeTerms,
      pick: { id in
        let desk = model.desk
        Task {
          if let other = try? await desk.door.rules.classPicked(id) as Door.ClassId? {
            try? await desk.door.readClassAgain(other)
          }
          model.changeTerms { try await $0.pickDatesFrom($1, picked: id) }
        }
      })
    Hint(now.termsTab.isOwn ? Labels.aboutOwnDates : Labels.aboutTerms)
    fields.top
    fields.rows
    HStack {
      AddTerm(tab: now.termsTab, change: model.changeTerms)
      Hint(now.termsTab.foot)
    }
  }
}
