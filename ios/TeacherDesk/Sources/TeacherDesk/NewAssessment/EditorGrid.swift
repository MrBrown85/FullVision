import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// The rubric as a grid to type in (web/rubric/EditorGrid.tsx).
struct EditorGrid: View {
  let shown: Rules.EditorShown
  let isWindow: Bool
  let act: (Rules.RubricAct) -> Void
  let remove: (Door.RowId) -> Void
  @Binding var commenting: String?
  let focus: FocusState<EditorFocus?>.Binding

  var body: some View {
    Grid(alignment: .topLeading, horizontalSpacing: RubricLines.gap, verticalSpacing: 0) {
      GridRow {
        RubricCorner()
        ForEach(shown.heads, id: \.key) { head in
          if shown.isSingle {
            LevelHeading(name: head.name, number: "", tone: head.tone)
          } else {
            EditorLevel(head: head, shown: shown, act: act, focus: focus)
          }
        }
        if shown.canAddLevel { addLevel }
      }
      ForEach(Array(shown.rows.enumerated()), id: \.element.id) { at, row in
        GridRow {
          EditorRowHead(
            row: row, isFirst: at == 0, isLast: at == shown.rows.count - 1, isWindow: isWindow, act: act,
            remove: remove, commenting: $commenting, focus: focus)
          ForEach(row.cells, id: \.key) {
            EditorCellPart(cell: $0, row: row, shown: shown, act: act, commenting: $commenting, focus: focus)
          }
          if shown.canAddLevel { Color.clear.frame(width: Self.last, height: 0).modifier(RubricCell(wide: Self.last)) }
        }
      }
      if commenting == "overall" || shown.overall.contains(where: { !$0.text.isEmpty }) {
        GridRow {
          Text(Labels.overallComment).font(.system(size: Look.textBase, weight: .semibold))
            .modifier(RubricCell(wide: RubricLines.first))
          EditorComments(
            comments: shown.overall, isOpen: commenting == "overall", hasRoom: shown.overallHasRoom,
            label: Labels.giveOverall
          ) {
            commenting = "overall"
          } type: {
            act(.overall($0, $1))
          }
          .modifier(RubricCell())
          .gridCellColumns(max(1, shown.heads.count + (shown.canAddLevel ? 1 : 0)))
        }
      }
    }
    // A level is its place, so one put in or taken away moves the words of those after it: each has a new box for them.
    .id(shown.heads.count)
    .modifier(RubricLines())
  }

  /// As wide as the button that adds a level.
  private static let last: CGFloat = 40

  private var addLevel: some View {
    Button {
      act(.addLevel)
    } label: {
      Text("+").font(.system(size: Look.textLg)).foregroundStyle(Look.link)
        .frame(width: 28, height: 28)
        .overlay {
          RoundedRectangle(cornerRadius: Look.radiusSm)
            .strokeBorder(Look.border, style: StrokeStyle(lineWidth: 1, dash: [3, 2]))
        }
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .help(Labels.addLevel).accessibilityLabel(Labels.addLevel)
    .frame(width: Self.last)
    .frame(maxHeight: .infinity)
  }
}

/// A level's name, typed in place, with a menu for what it counts as and for adding or taking levels away.
private struct EditorLevel: View {
  @State private var isOver = false
  let head: Rules.EditorHead
  let shown: Rules.EditorShown
  let act: (Rules.RubricAct) -> Void
  let focus: FocusState<EditorFocus?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: Look.space1) {
        FormText(label: Labels.levelName, saved: head.name, prompt: head.called, most: 40) {
          act(.level(.levelName, head.key, $0))
        }
        .labelsHidden()
        .textFieldStyle(.plain)
        .focused(focus, equals: .level(head.key))
        .padding(.horizontal, Look.space1)
        .padding(.vertical, 2)
        .overlay {
          if isOver || focus.wrappedValue == .level(head.key) {
            RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.text)
          }
        }
        .onHover { isOver = $0 }
        Text("\(Int(head.key))")
        menu
      }
      if !head.countsAs.isEmpty {
        Text(head.countsAs).font(.system(size: Look.textXs, weight: .medium)).padding(.leading, Look.space1)
      }
    }
    .fontWeight(.semibold)
    .modifier(LevelGround(tone: head.tone))
  }

  private var menu: some View {
    HouseMenu {
      if head.steps.isEmpty {
        Text("Counts as \(head.called). Add or rename a level to choose.")
      } else {
        Picker(
          Labels.countsAs,
          selection: Binding {
            head.step
          } set: {
            act(.level(.countsAs, head.key, $0))
          }
        ) { ForEach(head.steps) { Text($0.name).tag($0.id) } }
      }
      Divider()
      if shown.canAddLevel {
        Button(Labels.insertBefore) { act(.level(.levelBefore, head.key)) }
        Button(Labels.insertAfter) { act(.level(.levelAfter, head.key)) }
      }
      if shown.canRemoveLevel { Button(Labels.removeLevel) { act(.level(.removeLevel, head.key)) } }
    } label: {
      Drawing.chevron.padding(Look.space1)
    }
    .menuKind(.bare).menuIndicator(.hidden).fixedSize()
    .accessibilityLabel("\(head.called) Options")
  }
}

/// A row's name, its competencies, Grade Individually, and its settings behind ⋯.
private struct EditorRowHead: View {
  let row: Rules.EditorRow
  let isFirst: Bool
  let isLast: Bool
  let isWindow: Bool
  let act: (Rules.RubricAct) -> Void
  let remove: (Door.RowId) -> Void
  @Binding var commenting: String?
  let focus: FocusState<EditorFocus?>.Binding
  @State private var isSetting = false

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      FormText(
        label: Labels.criterionName, saved: row.name, prompt: Labels.nameCriterion, lines: 1...4,
        isUnnamed: row.isUnnamed,
        submit: { if let first = row.cells.first { focus.wrappedValue = .words(row.id, first.key) } },
        type: { act(.row(.rowName, row.id, $0)) }
      )
      .labelsHidden()
      .font(.system(size: Look.textBase, weight: .semibold))
      .focused(focus, equals: .row(row.id))
      .modifier(QuietBox(isIn: focus.wrappedValue == .row(row.id), isQuiet: true))
      // Its words are level with what is under them.
      .padding(.horizontal, -Look.space2 - 1)
      if let isOn = row.each {
        FormTick(symbol: "person", name: Labels.gradeEach, spoken: "\(Labels.gradeEach): \(row.name)", isOn: isOn) {
          act(.row(.each, row.id))
        }
        .help(isWindow ? Labels.aboutEach : "")
      }
      EditorTags(tags: row.tags, row: row.id.rawValue, isWindow: isWindow, act: act) {
        FormWords(words: "···") { isSetting.toggle() }
          .accessibilityLabel(Labels.weightAndPoints)
          .popover(isPresented: $isSetting, arrowEdge: .bottom) { settings }
        if commenting != row.id.rawValue {
          FormWords(words: Labels.addComments) { commenting = row.id.rawValue }
        }
      }
    }
    .modifier(RubricCell(wide: RubricLines.first))
  }

  private var settings: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      number(Labels.weight, row.weight) { act(.row(.weight, row.id, $0)) }
      if !row.points.isEmpty { Text(Labels.pointsEach).bold() }
      ForEach(row.points, id: \.key) { point in
        number(point.name, point.value) { act(.row(.points, row.id, level: point.key, $0)) }
      }
      Divider()
      line(Labels.duplicate) { act(.row(.duplicate, row.id)) }
      line(Labels.moveUp) { act(.row(.moveUp, row.id)) }.disabled(isFirst)
      line(Labels.moveDown) { act(.row(.moveDown, row.id)) }.disabled(isLast)
      line(Labels.removeCriterion) {
        isSetting = false
        remove(row.id)
      }
      .foregroundStyle(Look.danger)
      .disabled(isFirst && isLast)
    }
    .padding(Look.space3)
    .frame(width: 230)
  }

  private func line(_ name: String, press: @escaping () -> Void) -> some View {
    Button(name, action: press).buttonStyle(.bare).frame(maxWidth: .infinity, alignment: .leading)
  }

  private func number(_ name: String, _ value: String, type: @escaping (String) -> Void) -> some View {
    LabeledContent(name) {
      FormText(label: name, saved: value, type: type)
        .labelsHidden().textFieldStyle(.house).multilineTextAlignment(.trailing).frame(width: 64)
    }
  }
}

/// What one level of a row looks like, with its boxes and its comments under it.
private struct EditorCellPart: View {
  let cell: Rules.EditorCell
  let row: Rules.EditorRow
  let shown: Rules.EditorShown
  let act: (Rules.RubricAct) -> Void
  @Binding var commenting: String?
  let focus: FocusState<EditorFocus?>.Binding

  var body: some View {
    let isIn = focus.wrappedValue == .words(row.id, cell.key)
    VStack(alignment: .leading, spacing: Look.space1) {
      FormText(label: cell.spoken, saved: cell.words, prompt: cell.placeholder, lines: 1...20) {
        act(.row(.words, row.id, level: cell.key, $0))
      }
      .labelsHidden()
      .focused(focus, equals: .words(row.id, cell.key))
      .frame(maxWidth: .infinity, minHeight: 78, maxHeight: .infinity, alignment: .topLeading)
      .modifier(QuietBox(isIn: isIn))
      // All of the box takes the click, not its first line alone.
      .onTapGesture { focus.wrappedValue = .words(row.id, cell.key) }
      if shown.isAdvanced { boxes }
      EditorComments(
        comments: cell.comments, isOpen: commenting == row.id.rawValue, hasRoom: row.hasRoom, label: Labels.giveComment
      ) {
        commenting = row.id.rawValue
      } type: {
        act(.row(.comment, row.id, level: cell.key, at: $0, $1))
      }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .overlay(alignment: .top) { Look.dividerMedium.frame(height: 1) }
  }

  private var boxes: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      ForEach(cell.boxes) { box in
        HStack(alignment: .firstTextBaseline, spacing: 0) {
          EmptyTick()
          BoxLabel(label: box.label) { act(.row(.box, row.id, "\(box.id.rawValue)|\($0)")) }
        }
      }
      FormWords(words: Labels.addBox) { act(.row(.addBox, row.id, level: cell.key)) }
    }
  }
}

/// What a tick box of the rubric's looks for.
private struct BoxLabel: View {
  let label: String
  let type: (String) -> Void
  @FocusState private var isIn: Bool

  var body: some View {
    FormText(label: Labels.checkbox, saved: label, prompt: Labels.lookFor, lines: 1...3, type: type)
      .labelsHidden()
      .focused($isIn)
      .modifier(QuietBox(isIn: isIn, isQuiet: true))
  }
}

/// Comments kept to give again. Open, a line to type in for each, and an empty one after them. Closed, a bubble for each.
private struct EditorComments: View {
  let comments: [Rules.EditorComment]
  let isOpen: Bool
  let hasRoom: Bool
  let label: String
  let open: () -> Void
  let type: (Int, String) -> Void

  private static let longest = 500
  /// The box with the keyboard, by its place. Return goes to the next.
  @FocusState private var at: Int?

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if isOpen {
        let isNew = hasRoom && comments.last?.text != ""
        ForEach(0..<(comments.count + (isNew ? 1 : 0)), id: \.self) { at in
          HStack(spacing: Look.space1) {
            FormText(
              label: label, saved: at < comments.count ? comments[at].text : "", prompt: Labels.addComment,
              lines: 1...4, most: Self.longest,
              submit: { self.at = at + 1 }, type: { type(at, $0) }
            )
            .focused($at, equals: at)
            .labelsHidden()
            .modifier(QuietBox(isIn: self.at == at))
            if at < comments.count { uses(comments[at]) }
          }
        }
      } else {
        ForEach(Array(comments.enumerated()), id: \.offset) { _, comment in
          Button(action: open) {
            HStack(spacing: Look.space1) {
              Text(comment.text).lineLimit(3).multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
              uses(comment)
            }
            .foregroundStyle(Look.btnTintText)
            .padding(.horizontal, Look.space2)
            .padding(.vertical, Look.space1)
            .background(Look.btnTint, in: .rect(cornerRadius: 10))
            .contentShape(.rect)
          }
          .buttonStyle(.bare)
          .help(comment.text)
        }
      }
    }
  }

  @ViewBuilder private func uses(_ comment: Rules.EditorComment) -> some View {
    if comment.uses > 0 {
      Text("\(Int(comment.uses))×").font(.system(size: Look.textXs)).foregroundStyle(Look.text2).fixedSize()
    }
  }
}
