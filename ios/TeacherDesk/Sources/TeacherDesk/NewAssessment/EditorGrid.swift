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

  private static let first: CGFloat = 200

  var body: some View {
    Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        Text(Labels.criterion).bold().padding(Look.space2).frame(width: Self.first, alignment: .leading)
        ForEach(shown.heads, id: \.key) { head in
          if shown.isSingle {
            LevelHeading(name: head.name, number: "", tone: head.tone)
          } else {
            EditorLevel(head: head, shown: shown, act: act, focus: focus)
          }
        }
        if shown.canAddLevel {
          Button("+") { act(.addLevel) }.help(Labels.addLevel).accessibilityLabel(Labels.addLevel)
            .padding(Look.space1)
        }
      }
      ForEach(Array(shown.rows.enumerated()), id: \.element.id) { at, row in
        Divider()
        GridRow {
          EditorRowHead(
            row: row, isFirst: at == 0, isLast: at == shown.rows.count - 1, isWindow: isWindow, act: act,
            remove: remove, commenting: $commenting, focus: focus
          )
          .frame(width: Self.first, alignment: .leading)
          ForEach(row.cells, id: \.key) {
            EditorCellPart(cell: $0, row: row, shown: shown, act: act, commenting: $commenting, focus: focus)
          }
        }
      }
      if commenting == "overall" || shown.overall.contains(where: { !$0.text.isEmpty }) {
        Divider()
        GridRow {
          Text(Labels.overallComment).bold().padding(Look.space2)
          EditorComments(
            comments: shown.overall, isOpen: commenting == "overall", hasRoom: shown.overallHasRoom,
            label: Labels.giveOverall
          ) {
            commenting = "overall"
          } type: {
            act(.overall($0, $1))
          }
          .padding(Look.space2)
          .gridCellColumns(max(1, shown.heads.count))
        }
      }
    }
    // A level is its place, so one put in or taken away moves the words of those after it: each has a new box for them.
    .id(shown.heads.count)
    .font(.system(size: Look.textSm))
    .background(Look.surface)
    .clipShape(.rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
  }
}

/// A level's name, typed in place, with a menu for what it counts as and for adding or taking levels away.
private struct EditorLevel: View {
  let head: Rules.EditorHead
  let shown: Rules.EditorShown
  let act: (Rules.RubricAct) -> Void
  let focus: FocusState<EditorFocus?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      FormText(label: Labels.levelName, saved: head.name, prompt: head.called, most: 40) {
        act(.level(.levelName, head.key, $0))
      }
      .labelsHidden()
      .textFieldStyle(.plain)
      .bold()
      .focused(focus, equals: .level(head.key))
      HStack(spacing: Look.space1) {
        Text("\(Int(head.key))")
        Spacer(minLength: 0)
        menu
      }
      if !head.countsAs.isEmpty { Text(head.countsAs).font(.system(size: Look.textXs)) }
    }
    .foregroundStyle(Look.markWords(head.tone))
    .padding(Look.space2)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Look.markSoft(head.tone))
  }

  private var menu: some View {
    Menu {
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
      Image(systemName: "chevron.down")
    }
    .menuStyle(.button).buttonStyle(.borderless).menuIndicator(.hidden).fixedSize()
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
    VStack(alignment: .leading, spacing: Look.space1) {
      FormText(
        label: Labels.criterionName, saved: row.name, prompt: Labels.nameCriterion, lines: 1...4,
        isUnnamed: row.isUnnamed,
        submit: { if let first = row.cells.first { focus.wrappedValue = .words(row.id, first.key) } },
        type: { act(.row(.rowName, row.id, $0)) }
      )
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .bold()
      .focused(focus, equals: .row(row.id))
      EditorTags(tags: row.tags, row: row.id.rawValue, isWindow: isWindow, act: act)
      if let isOn = row.each {
        Toggle(
          Labels.gradeEach,
          isOn: Binding {
            isOn
          } set: { _ in
            act(.row(.each, row.id))
          }
        )
        .toggleStyle(.checkbox)
        .help(isWindow ? Labels.aboutEach : "")
        .accessibilityLabel("\(Labels.gradeEach): \(row.name)")
      }
      HStack(spacing: Look.space2) {
        Button {
          isSetting.toggle()
        } label: {
          Image(systemName: "ellipsis")
        }
        .accessibilityLabel(Labels.weightAndPoints)
        .popover(isPresented: $isSetting, arrowEdge: .bottom) { settings }
        if commenting != row.id.rawValue { Button(Labels.addComments) { commenting = row.id.rawValue } }
      }
      .buttonStyle(.plain)
      .foregroundStyle(Look.link)
    }
    .padding(Look.space2)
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
    Button(name, action: press).buttonStyle(.plain).frame(maxWidth: .infinity, alignment: .leading)
  }

  private func number(_ name: String, _ value: String, type: @escaping (String) -> Void) -> some View {
    LabeledContent(name) {
      FormText(label: name, saved: value, type: type)
        .labelsHidden().textFieldStyle(.roundedBorder).multilineTextAlignment(.trailing).frame(width: 64)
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
    VStack(alignment: .leading, spacing: Look.space1) {
      FormText(label: cell.spoken, saved: cell.words, prompt: cell.placeholder, lines: 2...12) {
        act(.row(.words, row.id, level: cell.key, $0))
      }
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .focused(focus, equals: .words(row.id, cell.key))
      if shown.isAdvanced {
        ForEach(cell.boxes) { box in
          HStack(spacing: Look.space1) {
            Image(systemName: "square").foregroundStyle(Look.text3)
            FormText(label: Labels.checkbox, saved: box.label, prompt: Labels.lookFor, lines: 1...3) {
              act(.row(.box, row.id, "\(box.id.rawValue)|\($0)"))
            }
            .labelsHidden()
            .textFieldStyle(.roundedBorder)
          }
        }
        Button(Labels.addBox) { act(.row(.addBox, row.id, level: cell.key)) }
          .buttonStyle(.plain).foregroundStyle(Look.link)
      }
      EditorComments(
        comments: cell.comments, isOpen: commenting == row.id.rawValue, hasRoom: row.hasRoom, label: Labels.giveComment
      ) {
        commenting = row.id.rawValue
      } type: {
        act(.row(.comment, row.id, level: cell.key, at: $0, $1))
      }
    }
    .padding(Look.space2)
    .frame(maxWidth: .infinity, alignment: .topLeading)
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
            .textFieldStyle(.roundedBorder)
            if at < comments.count { uses(comments[at]) }
          }
        }
      } else {
        ForEach(Array(comments.enumerated()), id: \.offset) { _, comment in
          Button(action: open) {
            HStack(alignment: .top, spacing: Look.space1) {
              Text(comment.text).lineLimit(3).multilineTextAlignment(.leading)
              uses(comment)
            }
            .padding(6)
            .background(Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
          }
          .buttonStyle(.plain)
          .help(comment.text)
        }
      }
    }
  }

  @ViewBuilder private func uses(_ comment: Rules.EditorComment) -> some View {
    if comment.uses > 0 { Text("\(Int(comment.uses))×").foregroundStyle(Look.text2).fixedSize() }
  }
}
