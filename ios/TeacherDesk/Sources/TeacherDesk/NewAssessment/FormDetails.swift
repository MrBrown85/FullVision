import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// What it is, where it goes, when, and who for (web/Details.tsx).
struct FormDetails: View {
  let model: NewAssessmentModel
  @FocusState private var isInTitle: Bool

  private var shown: Rules.FormShown { model.shown }

  var body: some View {
    FormCard {
      FormField(label: Labels.title, problem: model.problem(at: "title")) {
        FormText(
          label: Labels.title, saved: shown.title, prompt: Labels.titleExample, asked: model.titleAsked
        ) { model.did(.title, $0) }
        .textFieldStyle(.house(isWrong: !model.problem(at: "title").isEmpty)).controlSize(.large)
        .focused($isInTitle)
      }
      FormField(label: Labels.description, hint: shown.studentsSee ? Labels.studentsRead : "") {
        FormText(
          label: Labels.description, saved: shown.description, prompt: Labels.descriptionExample, lines: 2...12
        ) { model.did(.description, $0) }
        .textFieldStyle(.house).controlSize(.large)
      }
      if let handouts = shown.handouts { FormHandouts(handouts: handouts, model: model) }
      FitColumns(least: 170) {
        category
        FormKind(kinds: shown.kinds, model: model)
        FormField(label: Labels.module) {
          pick(Labels.module, shown.modules, shown.module) { model.did(.module, $0) }
        }
        FormDay(label: Labels.assigned, day: shown.assigned, hint: shown.seen) { model.did(.assigned, $0) }
        FormDay(
          label: Labels.due, day: shown.due, hint: shown.isDueEarly ? Labels.dueEarly : "", starts: shown.assigned
        ) { model.did(.due, $0) }
      }
      .padding(.top, Look.space2)
      if let classes = shown.classes { FormClasses(classes: classes, model: model).id(NewAssessmentPage.classes) }
      FormStudents(students: shown.students, model: model).padding(.top, Look.space1).padding(.bottom, Look.space2)
    }
    .onAppear { if !shown.isEdit, !model.isAtClasses { isInTitle = true } }
    .onChange(of: shown.stopAt) { if shown.stopAt == "title" { isInTitle = true } }
  }

  private var category: some View {
    FormField(label: Labels.category, problem: model.problem(at: "category")) {
      pick(Labels.category, shown.categories, shown.category) { model.did(.category, $0) }
      if shown.hasNoCategories {
        VStack(alignment: .leading, spacing: 0) {
          FormNote(hint: Labels.noCategories)
          FormWords(words: Labels.addCategories) { model.desk.leaveForCategories(model) }
        }
      }
    }
  }

  private func pick(
    _ name: String, _ choices: [Rules.FormChoice], _ chosen: String, _ choose: @escaping (String) -> Void
  ) -> some View {
    HousePicker(
      name,
      selection: Binding {
        chosen
      } set: {
        choose($0)
      }
    ) { ForEach(choices) { Text($0.name).tag($0.id) } }
    .labelsHidden().controlSize(.large).buttonSizing(.flexible)
    .frame(maxWidth: .infinity)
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
      FormField(label: Labels.newKind) {
        TextField(Labels.newKind, text: $typed, prompt: Text(Labels.kindExample).foregroundStyle(Look.text3))
          .textFieldStyle(.house).controlSize(.large)
          .focused($isIn)
          .onSubmit { end(true) }
          .onExitCommand { end(false) }
        HStack(spacing: Look.space3) {
          FormWords(words: Labels.add) { end(true) }
          FormWords(words: Shared.cancel) { end(false) }
        }
      }
      .onAppear { isIn = true }
      .onChange(of: isIn) { _, now in if !now, isAdding { end(true) } }
    } else {
      FormField(label: Labels.kind) { picker }
    }
  }

  private var picker: some View {
    HousePicker(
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
    .labelsHidden().controlSize(.large).buttonSizing(.flexible)
    .frame(maxWidth: .infinity)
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
  var hint = ""
  /// The day it starts on when one is added. '' for today.
  var starts = ""
  let choose: (String) -> Void

  var body: some View {
    FormField(label: label, hint: hint) {
      DayBox(name: label, day: day, addsOn: starts, canClear: true, isField: true, leave: choose)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// The teacher's other classes, to add it to, with its dates in each (web/Classes.tsx).
private struct FormClasses: View {
  let classes: Rules.ClassesShown
  let model: NewAssessmentModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      FormLabel(words: Labels.classes)
      Wrapping(across: Look.space2, down: Look.space2) {
        ClassChip(name: classes.here, isOn: true, isHere: true) {}
        ForEach(classes.others) { other in
          ClassChip(name: other.name, isOn: other.isOn, hasIt: other.hasIt) {
            model.did(.toClass, other.id.rawValue)
          }
          .help(other.hasIt ? Labels.alreadyThere : "")
        }
      }
      FormNote(hint: classes.already)
      if classes.hasDates { sameOrPer }
      ForEach(classes.dates) { each in
        FitColumns(least: 160) {
          Text(each.name).fontWeight(.semibold).frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, Look.space6)
          FormField(label: Labels.assigned) {
            DayBox(name: Labels.assigned, day: each.assigned, isField: true) {
              model.did(.assignedThere, "\(each.id.rawValue)|\($0)")
            }
          }
          FormField(label: Labels.due) {
            DayBox(name: Labels.due, day: each.due, addsOn: each.assigned, canClear: true, isField: true) {
              model.did(.dueThere, "\(each.id.rawValue)|\($0)")
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(each.name)
      }
    }
  }

  private var sameOrPer: some View {
    HStack(spacing: Look.space2) {
      FormLabel(words: Labels.dates)
      Segments(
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
      .labelsHidden().fixedSize()
    }
  }
}

/// A class it is for, or could be.
private struct ClassChip: View {
  let name: String
  let isOn: Bool
  /// The form's own, which stays on.
  var isHere = false
  /// It has a copy already.
  var hasIt = false
  let press: () -> Void

  var body: some View {
    let isLit = isOn && !hasIt
    Button(action: press) {
      HStack(spacing: Look.space1) {
        if isLit { Image(systemName: "checkmark").font(.system(size: 10, weight: .bold)) }
        Text(name)
      }
      .font(.system(size: Look.textBase))
      .foregroundStyle(hasIt ? Look.text2 : Look.text)
      .padding(.horizontal, Look.space3)
      .frame(minHeight: Look.space8)
      .background(isLit ? Look.activeLight : hasIt ? Look.bg : Look.surface, in: .rect(cornerRadius: Look.radiusSm))
      .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(isLit ? Look.active : Look.border) }
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .disabled(hasIt)
    .allowsHitTesting(!isHere)
    .accessibilityLabel(name)
    .accessibilityAddTraits(isLit ? .isSelected : [])
  }
}
