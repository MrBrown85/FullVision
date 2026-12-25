import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// One student: what they see, what they have done, and their card (features/class-settings/web/PagePanel.tsx).
struct PagePanelView: View {
  let model: StudentPageModel
  let panel: Rules.PagePanel
  let print: @MainActor ([Rules.CardFaceNow]) async -> Void

  var body: some View {
    let student = panel.student
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space3) {
        HStack(alignment: .top) {
          Text(student.name).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
          Spacer(minLength: Look.space2)
          Button(Labels.close) { model.opened = nil }.keyboardShortcut(.cancelAction)
        }
        Hint(panel.lastOpened)
        Button("Preview as \(student.firstName)") { model.openPreview(of: student.id) }
        if model.now?.mayChange == true { sees(student) }
        part("What \(student.firstName) Has Done") { facts(panel.done) }
        part(Labels.card) {
          facts(panel.card)
          if let line = model.now?.lines.first(where: { $0.student.id == student.id }), !line.cardId.isEmpty {
            Wrapping(across: 6, down: 6) {
              if line.isLocked { Button(Labels.unlock) { model.unlock(line.cardId) } }
              replace(Labels.replaceAndShow, Labels.aboutReplaceShow, true)
              replace(Labels.replaceAndPrint, Labels.aboutReplacePrint, false)
            }
            .disabled(model.isBusy)
          }
        }
      }
      .font(.system(size: Look.textBase))
      .padding(Look.space6)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .background(Look.surface)
    .overlay(alignment: .leading) { Look.dividerMedium.frame(width: 1) }
  }

  private func replace(_ name: String, _ about: String, _ isShown: Bool) -> some View {
    Button(name) { Task { await model.make(.one, [panel.student.id], isShown: isShown, print: print) } }.help(about)
  }

  private func part(_ title: String, @ViewBuilder _ inside: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Divider()
      Text(title).fontWeight(.semibold).accessibilityAddTraits(.isHeader)
      inside()
    }
  }

  private func facts(_ facts: [Rules.PageFact]) -> some View {
    ForEach(facts, id: \.self) { fact in
      HStack(alignment: .firstTextBaseline) {
        Text(fact.name).foregroundStyle(Look.text2)
        Spacer(minLength: Look.space2)
        VStack(alignment: .trailing, spacing: 0) {
          Text(fact.says)
          if let about = fact.about { Hint(about) }
        }
      }
    }
  }

  private func sees(_ student: Door.PageStudent) -> some View {
    part("What \(student.firstName) Sees") {
      if model.now?.switches.extras != nil { grade(student) }
      Text("Student Page")
      Picker(
        "Student Page",
        selection: Binding {
          student.isPaused
        } set: {
          model.change([student.id], Door.SeenChange(grade: nil, isPaused: $0))
        }
      ) {
        Text(Labels.open).tag(false)
        Text(Labels.paused).tag(true)
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      Hint(panel.page)
    }
  }

  @ViewBuilder private func grade(_ student: Door.PageStudent) -> some View {
    Text(Labels.overallGrade)
    Picker(
      Labels.overallGrade,
      selection: Binding {
        student.grade
      } set: {
        model.change([student.id], Door.SeenChange(grade: $0, isPaused: nil))
      }
    ) {
      Text("\(Labels.useClass) (\(model.now?.classShows == true ? "Shown" : "Hidden"))").tag(Door.OwnGrade.class)
      Text(Labels.show).tag(Door.OwnGrade.show)
      Text(Labels.hide).tag(Door.OwnGrade.hide)
    }
    .labelsHidden()
    Hint(panel.sees)
  }
}

/// The cards just made, large, one at a time, for a student beside the teacher to scan or type
/// (features/class-settings/web/ShowCards.tsx).
struct ShowCards: View {
  let faces: [Rules.CardFaceNow]
  @State private var at = 0
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(spacing: Look.space4) {
      HStack {
        Text("\(faces[at].name)’s Card").font(.system(size: Look.textXl, weight: .bold))
        Spacer(minLength: 0)
        if faces.count > 1 { Text("\(at + 1) of \(faces.count)").monospacedDigit() }
      }
      CardFace(face: faces[at])
        .frame(width: 288, height: 189)
        .scaleEffect(1.8)
        .frame(width: 520, height: 342)
        .overlay { Rectangle().strokeBorder(.black) }
      HStack {
        Spacer(minLength: 0)
        if at > 0 { Button(Rules.ClassSettingsLabels.back) { at -= 1 }.keyboardShortcut(.leftArrow, modifiers: []) }
        Button(Rules.ClassSettingsLabels.done) { dismiss() }.keyboardShortcut(.cancelAction)
        if at + 1 < faces.count {
          Button("Next: \(faces[at + 1].name)") { at += 1 }.keyboardShortcut(.defaultAction)
            .background {
              Button("") { at += 1 }.keyboardShortcut(.rightArrow, modifiers: []).opacity(0).accessibilityHidden(true)
            }
        }
      }
    }
    .padding(Look.space5)
    .frame(width: 620)
  }
}
