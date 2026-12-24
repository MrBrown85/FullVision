import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// What it is, where it goes, when, and who for (web/Details.tsx).
struct FormDetails: View {
  let model: NewAssessmentModel
  @FocusState private var isInTitle: Bool

  private var shown: Rules.FormShown { model.shown }

  var body: some View {
    Section {
      noted("title") {
        FormText(
          label: Labels.title, saved: shown.title, prompt: Labels.titleExample, asked: model.titleAsked
        ) { model.did(.title, $0) }
        .focused($isInTitle)
      }
      noted("", hint: shown.studentsSee ? Labels.studentsRead : "") {
        FormText(label: Labels.description, saved: shown.description, lines: 2...6) { model.did(.description, $0) }
      }
      if let handouts = shown.handouts { FormHandouts(handouts: handouts, model: model) }
      noted("category") {
        pick(Labels.category, shown.categories, shown.category) { model.did(.category, $0) }
      }
      if shown.hasNoCategories {
        HStack(spacing: Look.space1) {
          Text(Labels.noCategories).foregroundStyle(Look.text2)
          Button(Labels.addCategories) { model.desk.addCategories(for: model) }
            .buttonStyle(.plain).foregroundStyle(Look.link).pointerStyle(.link)
        }
        .font(.callout)
      }
      FormKind(kinds: shown.kinds, model: model)
      pick(Labels.module, shown.modules, shown.module) { model.did(.module, $0) }
      noted("", hint: shown.seen) {
        FormDay(label: Labels.assigned, day: shown.assigned) { model.did(.assigned, $0) }
      }
      noted("", hint: shown.isDueEarly ? Labels.dueEarly : "") {
        FormDay(label: Labels.due, day: shown.due, starts: shown.assigned) { model.did(.due, $0) }
      }
    }
    .onAppear { if !shown.isEdit, !model.isAtClasses { isInTitle = true } }
    .onChange(of: shown.stopAt) { if shown.stopAt == "title" { isInTitle = true } }
    if let classes = shown.classes { FormClasses(classes: classes, model: model).id(NewAssessmentSheet.classes) }
    FormStudents(students: shown.students, model: model)
  }

  private func noted(_ part: String, hint: String = "", @ViewBuilder _ box: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      box()
      FormNote(problem: part.isEmpty ? "" : model.problem(at: part), hint: hint)
    }
  }

  private func pick(
    _ name: String, _ choices: [Rules.FormChoice], _ chosen: String, _ choose: @escaping (String) -> Void
  ) -> some View {
    Picker(
      name,
      selection: Binding {
        chosen
      } set: {
        choose($0)
      }
    ) { ForEach(choices) { Text($0.name).tag($0.id) } }
  }
}

/// What kind of task it is, or a word of the teacher's own.
private struct FormKind: View {
  let kinds: Rules.KindsShown
  let model: NewAssessmentModel
  @State private var typed = ""
  @State private var isAdding = false
  @FocusState private var isIn: Bool

  /// No kind is kept as a sign alone.
  private static let add = "+"

  var body: some View {
    if isAdding {
      HStack(spacing: Look.space2) {
        TextField(Labels.newKind, text: $typed, prompt: Text(Labels.kindExample).foregroundStyle(Look.text3))
          .focused($isIn)
          .onSubmit { end(true) }
          .onExitCommand { end(false) }
        Button(Labels.add) { end(true) }
        Button(Shared.cancel) { end(false) }
      }
      .onAppear { isIn = true }
      .onChange(of: isIn) { _, now in if !now, isAdding { end(true) } }
    } else {
      Picker(
        Labels.kind,
        selection: Binding {
          kinds.chosen
        } set: {
          if $0 == Self.add { isAdding = true } else { model.did(.kind, $0) }
        }
      ) {
        ForEach(kinds.usual) { Text($0.name).tag($0.id) }
        if !kinds.own.isEmpty { Section(Labels.thisClass) { ForEach(kinds.own) { Text($0.name).tag($0.id) } } }
        Divider()
        Text(Labels.addKind).tag(Self.add)
      }
    }
  }

  /// Return, Add and leaving the box keep the word. Escape and Cancel put the list back as it was.
  private func end(_ isKept: Bool) {
    guard isAdding else { return }
    isAdding = false
    if isKept, !typed.trimmingCharacters(in: .whitespaces).isEmpty { model.did(.addKind, typed) }
    typed = ""
  }
}

/// A day that can be left out.
struct FormDay: View {
  let label: String
  /// '' for none.
  let day: String
  /// The day it starts on when one is added. '' for today.
  var starts = ""
  let choose: (String) -> Void

  var body: some View {
    LabeledContent(label) { DayBox(name: label, day: day, addsOn: starts, canClear: true, leave: choose) }
  }
}

/// The teacher's other classes, to add it to, with its dates in each (web/Classes.tsx).
private struct FormClasses: View {
  let classes: Rules.ClassesShown
  let model: NewAssessmentModel

  var body: some View {
    Section(Labels.classes) {
      VStack(alignment: .leading, spacing: Look.space2) {
        Wrapping(across: 6, down: 6) {
          PressChip(name: classes.here, isOn: true, isOff: true) {}
          ForEach(classes.others) { other in
            PressChip(name: other.name, isOn: other.isOn, isOff: other.hasIt) { model.did(.toClass, other.id.rawValue) }
              .help(other.hasIt ? Labels.alreadyThere : "")
          }
        }
        FormNote(hint: classes.already)
      }
      if classes.hasDates {
        Picker(
          Labels.dates,
          selection: Binding {
            classes.isPerClass
          } set: {
            model.did(.perClass, $0)
          }
        ) {
          Text(Labels.sameDates).tag(false)
          Text(Labels.perClass).tag(true)
        }
        .pickerStyle(.segmented)
      }
      ForEach(classes.dates) { each in
        LabeledContent(each.name) {
          HStack(spacing: Look.space2) {
            DayBox(name: Labels.assigned, day: each.assigned) { model.did(.assignedThere, "\(each.id.rawValue)|\($0)") }
            DayBox(name: Labels.due, day: each.due, addsOn: each.assigned, canClear: true) {
              model.did(.dueThere, "\(each.id.rawValue)|\($0)")
            }
          }
        }
      }
    }
  }
}

/// A chip that is on or off.
struct PressChip: View {
  let name: String
  let isOn: Bool
  var isOff = false
  var colour: Color?
  /// Its words while it is not pressed.
  var ink: Color?
  let press: () -> Void

  var body: some View {
    let fill = colour ?? Look.activeFill
    Button(action: press) {
      HStack(spacing: Look.space1) {
        if isOn { Image(systemName: "checkmark").imageScale(.small) }
        Text(name).lineLimit(1)
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(isOn ? Look.onFill : ink ?? Look.text)
      .padding(.horizontal, Look.space3)
      .frame(height: 26)
      .background(isOn ? fill : Look.controlFill, in: .capsule)
      .contentShape(.capsule)
    }
    .buttonStyle(.plain)
    .disabled(isOff)
    .accessibilityLabel(name)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
