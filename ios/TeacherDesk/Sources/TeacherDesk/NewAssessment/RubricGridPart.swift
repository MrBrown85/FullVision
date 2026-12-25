import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// A rubric to read, with every level's words (web/rubric/RubricGrid.tsx).
struct RubricGridPart: View {
  let look: Rules.RubricLook
  /// Turns Grade Individually on or off on a row, where it can be.
  var each: ((Door.RowId) -> Void)?

  var body: some View {
    Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        cell { Text(Labels.criterion).bold() }.frame(width: 170)
        ForEach(look.heads, id: \.key) { head in
          LevelHeading(name: head.name, number: head.number, tone: head.tone)
        }
      }
      ForEach(look.rows, id: \.id) { row in
        Divider()
        GridRow { line(row) }
      }
    }
    .font(.system(size: Look.textSm))
    .background(Look.surface)
    .clipShape(.rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
  }

  @ViewBuilder private func line(_ row: Rules.RubricLine) -> some View {
    cell {
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(row.name).bold()
        ForEach(row.tags, id: \.self) { Text($0).font(.system(size: Look.textXs)).foregroundStyle(Look.link) }
        if let isOn = row.each, let each {
          Toggle(
            Labels.gradeEach,
            isOn: Binding {
              isOn
            } set: { _ in
              each(row.id)
            }
          )
          .toggleStyle(.checkbox)
          .accessibilityLabel("\(Labels.gradeEach): \(row.name)")
        }
      }
    }
    .frame(width: 170)
    ForEach(row.cells, id: \.key) { at in
      cell {
        VStack(alignment: .leading, spacing: Look.space1) {
          if !at.words.isEmpty { Text(at.words) }
          ForEach(Array(at.boxes.enumerated()), id: \.offset) { _, box in
            Label(box, systemImage: "square").labelStyle(.titleAndIcon)
          }
        }
      }
    }
  }

  private func cell(@ViewBuilder _ words: () -> some View) -> some View {
    words()
      .fixedSize(horizontal: false, vertical: true)
      .padding(Look.space2)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

/// A level's name over its column, on its own pale colour.
struct LevelHeading: View {
  let name: String
  let number: String
  let tone: Double

  var body: some View {
    HStack(spacing: Look.space1) {
      Text(name).bold().lineLimit(2)
      Spacer(minLength: 0)
      Text(number)
    }
    .foregroundStyle(Look.markWords(tone))
    .padding(Look.space2)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .background(Look.markSoft(tone))
  }
}

/// Rubrics at the left, and the one chosen whole beside them: the class's own, or another class's to copy
/// (web/rubric/PickPane.tsx).
struct RubricPick: View {
  enum From { case another }

  let model: NewAssessmentModel
  let from: From?
  @Environment(Desk.self) private var desk
  @State private var search = ""
  @State private var picked: Door.RubricId?
  @State private var shown: Rules.FormRubricPick?
  @State private var classes: [Door.OtherClass] = []
  @State private var fromClass: Door.ClassId?
  @State private var here: Set<Door.ClassId> = []
  @FocusState private var isIn: Bool

  private struct Asked: Equatable {
    let version: Int
    let search: String
    let picked: Door.RubricId?
    let from: Door.ClassId?
    let isHere: Bool
  }

  private var isHere: Bool { fromClass.map { here.contains($0) } ?? false }

  var body: some View {
    let name = from == nil ? Labels.chooseRubric : Labels.copyFrom
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Text(shown?.look?.name ?? name).bold()
        Text(shown?.meta ?? "").foregroundStyle(Look.text2)
        Spacer(minLength: 0)
        Button(Labels.close) { model.start = nil }
        if from == nil, model.shown.scoring.rubric != nil { Button(Labels.useNone) { model.use(nil) } }
        Button(from == nil ? Labels.useRubric : Labels.copyAndUse, action: use)
          .buttonStyle(.borderedProminent)
          .disabled(shown?.chosen == nil)
      }
      HStack(alignment: .top, spacing: Look.space3) {
        VStack(alignment: .leading, spacing: Look.space2) {
          over
          ScrollView { list }.frame(height: 260)
        }
        .frame(width: 230)
        ScrollView { if let look = shown?.look { RubricGridPart(look: look) } }
          .frame(maxWidth: .infinity)
          .frame(height: 290)
          .accessibilityLabel(Labels.preview)
      }
      Text("\(shown?.foot ?? "") \(from == nil ? Labels.pickKeys : "")").font(.callout).foregroundStyle(Look.text2)
    }
    .task(id: fromClass) {
      if from != nil, classes.isEmpty {
        classes = (try? await desk.door.readOtherClasses(model.classId)) ?? []
        if fromClass == nil { fromClass = classes.first?.id }
      }
      guard let fromClass else { return }
      try? await desk.door.lookInClass(fromClass)
      here.insert(fromClass)
    }
    .task(id: Asked(version: desk.version, search: search, picked: picked, from: fromClass, isHere: isHere)) {
      let rules = desk.door.rules
      let now: Rules.FormRubricPick?
      if from == nil {
        now = try? await rules.readFormRubrics(search, picked: picked)
      } else if let fromClass {
        now = try? await rules.readRubricsFrom(fromClass, picked: picked, isHere: isHere)
      } else {
        now = nil
      }
      if !Task.isCancelled, let now { shown = now }
    }
  }

  @ViewBuilder private var over: some View {
    if from == nil {
      TextField(Labels.findRubric, text: $search, prompt: Text(Labels.findRubric))
        .labelsHidden()
        .textFieldStyle(.roundedBorder)
        .focused($isIn)
        .onAppear { isIn = true }
        .onKeyPress(.downArrow) { step(1) }
        .onKeyPress(.upArrow) { step(-1) }
        .onSubmit(use)
        .onExitCommand { model.start = nil }
    } else {
      Picker(Labels.from, selection: $fromClass) { ForEach(classes) { Text($0.name).tag(Optional($0.id)) } }
        .onChange(of: fromClass) { picked = nil }
    }
  }

  private var list: some View {
    VStack(alignment: .leading, spacing: 2) {
      ForEach(shown?.groups ?? [], id: \.name) { group in
        Text(group.name).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
          .padding(.top, Look.space2)
        ForEach(group.rows) { row in
          let isChosen = row.id == shown?.chosen
          Button {
            picked = row.id
          } label: {
            VStack(alignment: .leading, spacing: 1) {
              Text(row.name).fontWeight(.medium)
              let about = [row.codes, row.last].filter { !$0.isEmpty }.joined(separator: " · ")
              if !about.isEmpty { Text(about).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(6)
            .background(isChosen ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusSm))
            .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityAddTraits(isChosen ? .isSelected : [])
        }
      }
      if shown?.groups.isEmpty == true { Text(shown?.none ?? "").foregroundStyle(Look.text2) }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.rubrics)
  }

  private func step(_ by: Int) -> KeyPress.Result {
    let rows = (shown?.groups ?? []).flatMap(\.rows).map(\.id)
    let now = rows.firstIndex { $0 == shown?.chosen } ?? 0
    if rows.indices.contains(now + by) { picked = rows[now + by] }
    return .handled
  }

  private func use() {
    guard let chosen = shown?.chosen else { return }
    if let fromClass, from != nil { model.copy(chosen, from: fromClass) } else { model.use(chosen) }
  }
}
