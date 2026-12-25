import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// The buttons for the cards, then each student with their card, their work, and what their page shows
/// (features/class-settings/web/PageStudents.tsx).
struct PageStudentsCard: View {
  @Bindable var model: StudentPageModel
  let now: Rules.StudentPageNow
  let print: @MainActor ([Rules.CardFaceNow]) async -> Void
  @State private var isPicking = false

  var body: some View {
    SettingsCard(title: "Students") {
      buttons
    } inside: {
      Hint(Labels.aboutList)
      ForEach(notes, id: \.self) { Hint($0) }
      until
      StickerRow(model: model)
      if now.cardsSay != nil, !now.students.isEmpty {
        Wrapping(across: 6, down: 6) {
          ForEach(now.filters) { filter in
            FilterPill(name: "\(filter.name) \(Int(filter.count))", isOn: filter.id == now.filter, ink: ink(filter)) {
              model.filter = filter.id
            }
          }
        }
        if !model.picked.isEmpty { PickedBar(model: model, now: now, print: print) }
        if now.lines.isEmpty { Hint(now.none) } else { list }
      }
    }
  }

  /// Where the cards stand: being made, printed, or what went wrong.
  private var notes: [String] {
    var lines = [model.doing == .making ? Labels.makingCards : "", model.heldSays, model.problem]
    if model.hasFailed { lines.append(Labels.couldNotLoad) }
    if now.cardsSay == nil, !model.hasFailed { lines.append(Labels.loadingCards) }
    if now.cardsSay != nil, now.students.isEmpty { lines.append(Labels.noStudents) }
    let isChecking = model.doing == .reading && model.hasNamed
    if isChecking, model.held == nil { lines.append(Labels.checkingCards) }
    return (lines + (isChecking ? [] : now.outcomes)).filter { !$0.isEmpty }
  }

  @ViewBuilder private var buttons: some View {
    Group {
      if model.hasFailed { Button(Rules.ClassSettingsLabels.tryAgain) { Task { await model.readCards() } } }
      if now.locked > 1 { Button(Labels.unlockAll) { model.unlockAll() } }
      if now.hasHandedOut { Button(Labels.newCodes) { make(.codes) } }
      if !now.make.isEmpty { Button(now.make) { make(.new) }.buttonStyle(.main) }
    }
    .disabled(model.isBusy)
    if model.held != nil { Button(Labels.printAgain) { Task { await model.printAgain(print) } } }
  }

  private func make(_ press: Rules.CardsPress) { Task { await model.make(press, print: print) } }

  /// Pick a Day… changes nothing until a day is in it.
  private var until: some View {
    let on = isPicking ? .day : now.untilOn
    return HStack(spacing: Look.space2) {
      Text(Labels.worksUntil).fontWeight(.semibold)
      HousePicker(
        Labels.worksUntil,
        selection: Binding {
          on
        } set: {
          isPicking = $0 == .day
          if $0 != .day { model.stop(on: $0 == .term ? now.until.termEnds : nil) }
        }
      ) { ForEach(now.untils) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      .fixedSize()
      if on == .day {
        DayBox(name: Labels.day, day: now.until.chosen ?? "", addsOn: now.until.day) {
          isPicking = false
          model.stop(on: $0)
        }
      }
      Hint(now.hasPassed ? "\(Labels.aboutUntil) \(Labels.dayPassed)" : Labels.aboutUntil)
    }
    .disabled(model.isBusy)
  }

  private var list: some View {
    let all = now.lines.map(\.student.id)
    let areAll = all.allSatisfy(model.ticked.contains)
    return Grid(alignment: .leading, horizontalSpacing: Look.space3, verticalSpacing: 6) {
      GridRow {
        Toggle(
          Labels.selectAllShown,
          isOn: Binding {
            areAll
          } set: {
            model.ticked = $0 ? Set(all) : []
          }
        )
        .labelsHidden()
        ForEach(
          [Labels.student, Labels.card, Labels.status, Labels.workSent] + (now.mayChange ? [Labels.overallGrade] : []),
          id: \.self
        ) { Hint($0) }
        Color.clear.frame(width: 1, height: 1)
      }
      ForEach(now.lines, id: \.student.id) { line in
        Divider()
        row(line)
      }
    }
    .toggleStyle(.houseTick)
  }

  private func row(_ line: Rules.PageLine) -> some View {
    let id = line.student.id
    return GridRow {
      Toggle(
        "Select \(line.student.name)",
        isOn: Binding {
          model.ticked.contains(id)
        } set: {
          if $0 { model.ticked.insert(id) } else { model.ticked.remove(id) }
        }
      )
      .labelsHidden()
      Button(line.student.name) { model.opened = model.opened == id ? nil : id }
        .buttonStyle(.blueWords)
        .frame(maxWidth: .infinity, alignment: .leading)
      Text(line.card)
      Text(line.status.words).foregroundStyle(ink(line.status.look))
      Text(line.sent)
      if now.mayChange { Text(line.grade) }
      if line.isLocked {
        Button(Labels.unlock) { model.unlock(line.cardId) }
          .buttonStyle(.blueWords).disabled(model.isBusy).accessibilityLabel("Unlock \(line.student.name)’s Card")
      }
    }
  }

  /// Not Printed is amber and Locked red, only while they hold someone.
  private func ink(_ filter: Rules.PageFilter) -> Color? {
    guard filter.count > 0 else { return nil }
    return filter.look == "amber" ? Look.noticeText : filter.look == "red" ? Look.danger : nil
  }

  private func ink(_ look: Rules.CardStatus.Look) -> Color {
    switch look {
    case .locked: Look.danger
    case .unprinted: Look.noticeText
    case .plain: Look.text2
    }
  }
}

/// Which students show: an edge, and blue while it is on (Parts.module.css, .chip).
private struct FilterPill: View {
  let name: String
  let isOn: Bool
  let ink: Color?
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      Text(name)
        .font(.system(size: Look.textSm, weight: isOn ? .semibold : .regular))
        .foregroundStyle(ink ?? (isOn ? Look.link : Look.text))
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space1)
        .background(isOn ? Look.activeLight : Look.surface, in: .capsule)
        .overlay { Capsule().strokeBorder(isOn ? Look.active : Look.border) }
        .contentShape(.capsule)
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

/// For the students ticked: what they see, their page, and their cards (features/class-settings/web/PickedBar.tsx).
private struct PickedBar: View {
  let model: StudentPageModel
  let now: Rules.StudentPageNow
  let print: @MainActor ([Rules.CardFaceNow]) async -> Void

  var body: some View {
    Wrapping(across: Look.space4, down: Look.space2) {
      Text("\(model.picked.count) Selected").bold()
      if now.mayChange {
        // Never against a switch the class doesn't have.
        if now.switches.extras != nil {
          group(Labels.overallGrade) {
            button(Labels.show, "Show Overall Grade", Labels.theySee, Door.SeenChange(grade: .show, isPaused: nil))
            button(Labels.hide, "Hide Overall Grade", Labels.theyDont, Door.SeenChange(grade: .hide, isPaused: nil))
            button(
              Labels.useClass, "Overall Grade: Use Class Setting", Labels.theyFollow,
              Door.SeenChange(grade: .class, isPaused: nil))
          }
        }
        group("Student Page") {
          button(Labels.pause, "Pause Student Page", Labels.pageOff, Door.SeenChange(grade: nil, isPaused: true))
          button(Labels.resume, "Resume Student Page", Labels.pageBack, Door.SeenChange(grade: nil, isPaused: false))
        }
      }
      group(Labels.card) {
        card(Labels.replaceAndShow, Labels.eachReplaceShow, true)
        card(Labels.replaceAndPrint, Labels.eachReplacePrint, false)
      }
      Button(Labels.clearSelection) { model.ticked = [] }.buttonStyle(.blueWords)
    }
    .controlSize(.small)
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.activeLight, in: .rect(cornerRadius: Look.radiusSm))
  }

  private func group(_ name: String, @ViewBuilder _ inside: () -> some View) -> some View {
    HStack(spacing: Look.space1) {
      Hint(name).fixedSize()
      inside()
    }
  }
  private func button(_ name: String, _ full: String, _ about: String, _ to: Door.SeenChange) -> some View {
    Button(name) { model.change(model.picked, to) }.help(about).accessibilityLabel(full)
  }
  private func card(_ name: String, _ about: String, _ isShown: Bool) -> some View {
    Button(name) { Task { await model.make(.many, model.picked, isShown: isShown, print: print) } }
      .help(about).disabled(model.isBusy)
  }
}
