import SwiftUI
import TeacherKit

private typealias Labels = Rules.RubricBankLabels

/// The rubric chosen, to read but not to type in (features/rubric-bank/web/Pane.tsx).
struct BankPane: View {
  let model: RubricBankModel
  let edit: () -> Void
  let makeNew: (Rules.RubricStart) -> Void
  let close: () -> Void
  let print: (PrintWork) -> Void
  @State private var isNaming = false
  @State private var isCopying = false
  @State private var isEveryUse = false
  @State private var losing: Losing?

  private static let few = 4
  private struct Losing: Identifiable { let id: Door.RubricId }

  var body: some View {
    if let rubric = model.rubric, let chosen = model.chosen {
      VStack(alignment: .leading, spacing: Look.space3) {
        head(rubric, chosen)
        if !rubric.note.isEmpty { Text(rubric.note).foregroundStyle(Look.text2) }
        if !rubric.rule.isEmpty { Text(rubric.rule).foregroundStyle(Look.text2) }
        if !rubric.soFar.isEmpty { soFar(rubric) }
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space3) {
            BankGrid(rubric: rubric)
            if let overall = rubric.overall { BankOverall(spread: overall, note: rubric.overallNote) }
            if !rubric.missing.isEmpty {
              Label("\(Labels.noMatchChip) \(rubric.missing)", systemImage: "xmark").foregroundStyle(Look.text2)
            }
          }
        }
        if rubric.copyHere.isEmpty { usedIn(rubric, chosen.id) }
      }
      .font(.system(size: Look.textSm))
      .padding(Look.space4)
      .onChange(of: model.chosen) { (isNaming, isEveryUse) = (false, false) }
      .sheet(item: $losing) { losing in DeleteRubricBox(classId: model.classId, id: losing.id) { model.delete($0) } }
      .sheet(isPresented: $isCopying) { CopyRubricBox(model: model, rubricId: chosen.id, name: rubric.name) }
    } else if model.shown?.isEmpty == true {
      VStack(spacing: Look.space3) {
        Text(Labels.noneHere).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Button(Labels.newRubric) { if let first = model.starts.first { makeNew(first) } }
          .buttonStyle(.main)
        if model.shown?.hasOthers == true { Button(Labels.copyFromOther) { model.showAll(true) } }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  private func head(_ rubric: Rules.BankRubric, _ chosen: RubricBankModel.Chosen) -> some View {
    HStack(alignment: .top, spacing: Look.space2) {
      VStack(alignment: .leading, spacing: 2) {
        if isNaming {
          BankName(name: rubric.name) {
            await model.rename($0)
          } done: {
            isNaming = false
          }
        } else {
          HStack(spacing: Look.space2) {
            Text(rubric.name).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
            if !rubric.style.isEmpty { Chip(words: rubric.style) }
          }
        }
        Text([rubric.about, rubric.linked].filter { !$0.isEmpty }.joined(separator: " · ")).foregroundStyle(Look.text2)
      }
      Spacer(minLength: 0)
      let isOther = !rubric.copyHere.isEmpty
      if isOther {
        Button(rubric.copyHere) { model.copyHere() }.buttonStyle(.main)
      } else {
        Button(Labels.edit, action: edit).buttonStyle(.main)
      }
      Button(Labels.print) { print(PrintWork(classId: chosen.from, rubricId: chosen.id, isOther: isOther)) }
      if !isOther {
        if model.shown?.hasOthers == true { Button(Labels.copyToClass) { isCopying = true } }
        HouseMenu {
          Button(Labels.duplicate) { model.duplicate() }
          Button(Labels.rename) { isNaming = true }
          Divider()
          Button(Labels.deleteRubric, systemImage: "trash", role: .destructive) { losing = Losing(id: chosen.id) }
        } label: {
          Image(systemName: "ellipsis")
        }
        .redLines(Labels.deleteRubric)
        .menuKind(.more).menuIndicator(.hidden).fixedSize()
        .accessibilityLabel(Labels.moreActions)
      }
    }
  }

  private func soFar(_ rubric: Rules.BankRubric) -> some View {
    HStack(spacing: Look.space3) {
      Text(Labels.classSoFar).bold()
      if rubric.showsStats {
        Text(rubric.soFar).fixedSize()
        if !rubric.works.isEmpty {
          HousePicker(Labels.counted, selection: Bindable(model).only) {
            Text(Labels.allAssessments).tag(Door.AssessmentId?.none)
            ForEach(rubric.works) { Text($0.title).tag(Optional($0.id)) }
          }
          .labelsHidden().frame(maxWidth: 200)
        }
        Text(Labels.onlyYou).lineLimit(2).foregroundStyle(Look.text2)
      }
      Spacer(minLength: 0)
      Toggle(
        Labels.showStats,
        isOn: Binding {
          rubric.showsStats
        } set: { isOn in
          Task { try? await model.desk.door.setShowsStats(isOn) }
        }
      )
      .toggleStyle(.houseSwitch).controlSize(.mini).fixedSize()
    }
  }

  /// Each assessment on it, newest first, four at most until the rest are asked for.
  private func usedIn(_ rubric: Rules.BankRubric, _ id: Door.RubricId) -> some View {
    let uses = isEveryUse ? rubric.uses : Array(rubric.uses.prefix(Self.few))
    return HStack(alignment: .top, spacing: Look.space2) {
      Wrapping(across: Look.space2, down: Look.space1) {
        if !uses.isEmpty { Text(Labels.usedIn).bold() }
        ForEach(uses) { use in
          Button(use.title.isEmpty ? "Untitled" : use.title) {
            close()
            model.desk.openWork(WorkLink(classId: model.classId, open: use.id))
          }
        }
        if uses.count < rubric.uses.count {
          Button("+ \(rubric.uses.count - uses.count) More") { isEveryUse = true }
            .buttonStyle(.bare).foregroundStyle(Look.link)
        }
      }
      .controlSize(.small)
      .frame(maxWidth: .infinity, alignment: .leading)
      Button(Labels.useInNew) {
        close()
        model.desk.makeAssessment(rubric: id)
      }
    }
  }
}

/// A box to rename it. Return, or leaving it, saves. Escape puts the name back.
private struct BankName: View {
  let name: String
  let save: (String) async -> Bool
  let done: () -> Void
  @State private var typed = ""
  @State private var isRefused = false
  @State private var isOver = false
  @FocusState private var isIn: Bool

  var body: some View {
    TextField(Labels.rubricName, text: $typed)
      .labelsHidden()
      .textFieldStyle(.house)
      .frame(width: 320)
      .focused($isIn)
      .overlay { if isRefused { RoundedRectangle(cornerRadius: 5).strokeBorder(Look.danger, lineWidth: 1.5) } }
      .onSubmit(end)
      .onExitCommand {
        isOver = true
        done()
      }
      .onChange(of: typed) { _, now in
        isRefused = false
        if now.count > 120 { typed = String(now.prefix(120)) }
      }
      .onChange(of: isIn) { _, now in if !now { end() } }
      .onAppear { (typed, isIn) = (name, true) }
  }

  private func end() {
    guard !isOver else { return }
    Task {
      if await save(typed) {
        isOver = true
        done()
      } else {
        isRefused = true
      }
    }
  }
}

/// The whole rubric: each row with its competencies and weight, and what every level says.
private struct BankGrid: View {
  let rubric: Rules.BankRubric

  var body: some View {
    Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        Text(Labels.criterion).bold().padding(Look.space2).frame(width: 180, alignment: .leading)
        ForEach(rubric.heads, id: \.key) { LevelHeading(name: $0.name, number: $0.value, tone: $0.tone) }
      }
      ForEach(rubric.rows) { row in
        Divider()
        GridRow {
          VStack(alignment: .leading, spacing: Look.space1) {
            if let spread = row.spread { BankPie(spread: spread) }
            Text(row.name).bold()
            ForEach(row.tags) { tag in
              HStack(spacing: 2) {
                if tag.isMissing { Image(systemName: "xmark").imageScale(.small) }
                Text(tag.name).lineLimit(1)
              }
              .font(.system(size: Look.textXs))
              .foregroundStyle(tag.isMissing ? Look.text2 : Look.link)
              .help(tag.isMissing ? "\(tag.name): \(Labels.noMatchChip)" : tag.name)
            }
            Text("Weight \(row.weight.formatted())").font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
          }
          .padding(Look.space2)
          .frame(width: 180, alignment: .leading)
          ForEach(row.cells, id: \.key, content: cell)
        }
      }
    }
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
    .clipShape(.rect(cornerRadius: Look.radius))
  }

  private func cell(_ cell: Rules.BankCell) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if !cell.words.isEmpty { Text(cell.words) }
      ForEach(Array(cell.boxes.enumerated()), id: \.offset) { _, box in Label(box, systemImage: "square") }
      if !cell.value.isEmpty { Text(cell.value).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space2)
    .frame(maxWidth: .infinity, alignment: .topLeading)
  }
}

/// How many of the class's scores are at each level. VoiceOver hears the counts, and they show on hover.
private struct BankPie: View {
  let spread: Rules.BankSpread

  var body: some View {
    let counts = spread.counts.filter { $0.count > 0 }
    let total = counts.reduce(0) { $0 + $1.count }
    Canvas { canvas, size in
      var from = Angle.degrees(-90)
      let middle = CGPoint(x: size.width / 2, y: size.height / 2)
      for each in counts {
        let to = from + .degrees(360 * each.count / max(total, 1))
        var slice = Path()
        slice.move(to: middle)
        slice.addArc(center: middle, radius: size.width / 2, startAngle: from, endAngle: to, clockwise: false)
        canvas.fill(slice, with: .color(Look.level(each.level)))
        from = to
      }
    }
    .frame(width: 34, height: 34)
    .help(spread.words)
    .accessibilityElement()
    .accessibilityLabel(spread.words)
  }
}

private struct BankOverall: View {
  let spread: Rules.BankSpread
  let note: String

  var body: some View {
    let counts = spread.counts.filter { $0.count > 0 }
    let total = counts.reduce(0) { $0 + $1.count }
    VStack(alignment: .leading, spacing: Look.space1) {
      Text("\(Text(Labels.overall).bold()) \(note)")
      GeometryReader { room in
        HStack(spacing: 2) {
          ForEach(counts, id: \.level) { each in
            Look.mark(each.level).frame(width: max(0, room.size.width * each.count / max(total, 1) - 2))
          }
        }
      }
      .frame(height: 10)
      .clipShape(.capsule)
      .accessibilityHidden(true)
      Text(spread.words).foregroundStyle(Look.text2)
    }
  }
}

/// The rubric to the teacher's other classes, with what each would get (web/CopyBox.tsx).
private struct CopyRubricBox: View {
  let model: RubricBankModel
  let rubricId: Door.RubricId
  let name: String
  @Environment(\.dismiss) private var dismiss
  @State private var choices: [Rules.CopyChoice]?
  @State private var ticked: [Door.ClassId] = []

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(Labels.copyTitle).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text("Copy “\(name)” into:")
      if let choices {
        ScrollView {
          VStack(alignment: .leading, spacing: Look.space2) {
            group(Labels.sameCourse, choices.filter(\.isSameCourse))
            group(Labels.otherClasses, choices.filter { !$0.isSameCourse })
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      HStack {
        Spacer()
        Button(Labels.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(button) {
          model.copy(to: ticked)
          dismiss()
        }
        .keyboardShortcut(.defaultAction)
        .disabled(ticked.isEmpty)
      }
    }
    .padding(Look.space5)
    .frame(width: 520, height: 460)
    .task {
      let door = model.desk.door
      for other in (try? await door.readOtherClasses(model.classId)) ?? [] { try? await door.lookInClass(other.id) }
      choices = (try? await door.rules.readBankCopies(model.classId, rubricId: rubricId)) ?? []
    }
    .task(id: ticked.count) { button = (try? await model.desk.door.rules.copyButton(Double(ticked.count))) ?? button }
  }

  @State private var button = Labels.copy

  @ViewBuilder private func group(_ name: String, _ choices: [Rules.CopyChoice]) -> some View {
    if !choices.isEmpty {
      Text(name).bold()
      ForEach(choices, id: \.classId) { choice in
        VStack(alignment: .leading, spacing: 2) {
          Toggle(
            choice.hasIt ? "\(choice.name) (\(Labels.alreadyHere))" : choice.name,
            isOn: Binding {
              ticked.contains(choice.classId)
            } set: { isOn in
              ticked.removeAll { $0 == choice.classId }
              if isOn { ticked.append(choice.classId) }
            }
          )
          .toggleStyle(.houseTick)
          .disabled(choice.hasIt)
          ForEach(choice.says, id: \.self) {
            Text($0).font(.callout).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
              .padding(.leading, Look.space5)
          }
        }
      }
    }
  }
}
