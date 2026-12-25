import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// A rubric to read, with every level's words (web/rubric/RubricGrid.tsx).
struct RubricGridPart: View {
  let look: Rules.RubricLook
  /// Turns Grade Individually on or off on a row, where it can be.
  var each: ((Door.RowId) -> Void)?

  var body: some View {
    Grid(alignment: .topLeading, horizontalSpacing: RubricLines.gap, verticalSpacing: 0) {
      GridRow {
        RubricCorner()
        ForEach(look.heads, id: \.key) { head in
          LevelHeading(name: head.name, number: head.number, tone: head.tone)
        }
      }
      ForEach(look.rows, id: \.id) { row in GridRow { line(row) } }
    }
    .modifier(RubricLines())
  }

  @ViewBuilder private func line(_ row: Rules.RubricLine) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(row.name).font(.system(size: Look.textBase, weight: .semibold))
      if !row.tags.isEmpty {
        VStack(alignment: .leading, spacing: Look.space1) {
          ForEach(row.tags, id: \.self) { tag in
            Text(tag).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).lineLimit(1)
              .padding(.horizontal, Look.space2)
              .padding(.vertical, 2)
              .background(Look.bgSecondary, in: .capsule)
          }
        }
      }
      if let isOn = row.each, let each {
        FormTick(symbol: "person", name: Labels.gradeEach, spoken: "\(Labels.gradeEach): \(row.name)", isOn: isOn) {
          each(row.id)
        }
      }
    }
    .modifier(RubricCell(wide: RubricLines.first))
    ForEach(row.cells, id: \.key) { at in
      VStack(alignment: .leading, spacing: Look.space1) {
        if !at.words.isEmpty { Text(at.words) }
        ForEach(Array(at.boxes.enumerated()), id: \.offset) { _, box in
          HStack(alignment: .firstTextBaseline, spacing: 6) {
            EmptyTick()
            Text(box)
          }
        }
      }
      .modifier(RubricCell())
    }
  }
}

/// What a rubric's grid looks like, to read and to type in (web/rubric/Grid.module.css).
struct RubricLines: ViewModifier {
  static let gap: CGFloat = 6
  static let first: CGFloat = 180

  func body(content: Content) -> some View {
    content.font(.system(size: Look.textSm)).lineSpacing(3).padding(.horizontal, Self.gap)
  }
}

/// "Criterion", over the rows' names.
struct RubricCorner: View {
  var body: some View {
    Text(Labels.criterion).fontWeight(.semibold).foregroundStyle(Look.text2)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(width: RubricLines.first, alignment: .leading)
  }
}

/// A cell of the grid, with a line over it. The lines stop between the columns.
struct RubricCell: ViewModifier {
  var wide: CGFloat?

  func body(content: Content) -> some View {
    content
      .fixedSize(horizontal: false, vertical: true)
      .padding(Look.space3)
      .frame(maxWidth: wide == nil ? .infinity : nil, maxHeight: .infinity, alignment: .topLeading)
      .frame(width: wide, alignment: .leading)
      .overlay(alignment: .top) { Look.dividerMedium.frame(height: 1) }
  }
}

/// A box to tick, on a rubric that is only read.
struct EmptyTick: View {
  var body: some View {
    RoundedRectangle(cornerRadius: 3).strokeBorder(Look.text3, lineWidth: 1.5).frame(width: 11, height: 11)
      .accessibilityHidden(true)
  }
}

/// A level's name over its column, on its own pale colour.
struct LevelHeading: View {
  let name: String
  let number: String
  let tone: Double

  var body: some View {
    HStack(spacing: Look.space1) {
      Text(name).lineLimit(2)
      Spacer(minLength: 0)
      Text(number)
    }
    .fontWeight(.semibold)
    .modifier(LevelGround(tone: tone))
  }
}

struct LevelGround: ViewModifier {
  let tone: Double

  func body(content: Content) -> some View {
    content
      .foregroundStyle(Look.text)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .background(colour, in: .rect(cornerRadius: 6))
  }

  private var colour: Color {
    switch tone {
    case 1: Look.score1Bg
    case 2: Look.score2Bg
    case 3: Look.score3Bg
    default: Look.score4Bg
    }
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
    RubricCard(label: name) {
      Text(shown?.look?.name ?? name).bold()
      Text(shown?.meta ?? "").font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(1)
    } buttons: {
      if from == nil, model.shown.scoring.rubric != nil { Button(Labels.useNone) { model.use(nil) } }
      Button(Labels.close) { model.start = nil }
      Button(from == nil ? Labels.useRubric : Labels.copyAndUse, action: use)
        .buttonStyle(.borderedProminent)
        .disabled(shown?.chosen == nil)
    } content: {
      HStack(alignment: .top, spacing: Look.space3) {
        VStack(alignment: .leading, spacing: Look.space2) {
          over
          ScrollView { list }.frame(maxHeight: 320)
        }
        .frame(width: 260)
        ScrollView { if let look = shown?.look { RubricGridPart(look: look) } }
          .frame(maxWidth: .infinity)
          .frame(maxHeight: 380)
          .accessibilityLabel(Labels.preview)
      }
      .padding(Look.space3)
      // As tall as its longest list, so nothing jumps as one is picked.
      .frame(height: 380 + 2 * Look.space3, alignment: .top)
    } foot: {
      Text("\(shown?.foot ?? "") \(from == nil ? Labels.pickKeys : "")")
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
    VStack(alignment: .leading, spacing: 0) {
      ForEach(shown?.groups ?? [], id: \.name) { group in
        if !group.name.isEmpty { ListHeading(words: group.name) }
        ForEach(group.rows) { row in
          let isChosen = row.id == shown?.chosen
          ListLine(isLit: isChosen) {
            picked = row.id
          } content: {
            VStack(alignment: .leading, spacing: 0) {
              Text(row.name).bold().foregroundStyle(isChosen ? Look.link : Look.text)
              if !row.codes.isEmpty { Text(row.codes).foregroundStyle(Look.text2) }
              if !row.last.isEmpty { Text(row.last).foregroundStyle(Look.text2) }
            }
          }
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

/// A group's name in a list to pick from (ui/Options.module.css).
struct ListHeading: View {
  let words: String

  var body: some View {
    Text(words).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text3)
      .padding(EdgeInsets(top: Look.space2, leading: Look.space3, bottom: 2, trailing: Look.space3))
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A line to pick, grey under the pointer or where the arrows are.
struct ListLine<Content: View>: View {
  let isLit: Bool
  let pick: () -> Void
  @ViewBuilder let content: Content
  @State private var isOver = false

  var body: some View {
    Button(action: pick) {
      content
        .font(.system(size: Look.textSm))
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Look.space3)
        .padding(.vertical, 6)
        .background(isLit || isOver ? Look.overlayHover : .clear)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .onHover { isOver = $0 }
  }
}
