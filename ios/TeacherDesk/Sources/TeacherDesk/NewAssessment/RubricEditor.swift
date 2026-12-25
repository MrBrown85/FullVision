import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// Writing a rubric, on the form and in a window (web/rubric/Editor.tsx). What each key does to it is the page rules'
/// (features/new-assessment/mac/rubricActs.ts).
struct RubricEditor: View {
  let shown: Rules.EditorShown
  /// In a window it has its style's sentence, and Grade Individually says when it is used.
  let isWindow: Bool
  let act: (Rules.RubricAct) -> Void
  /// Before a row students are scored on is taken off. Nil when nothing is lost.
  let removeAsk: (Door.RowId) async -> Rules.RubricAsks?
  let cancel: () -> Void
  let save: () -> Void

  /// Save was pressed with no name.
  @State private var isNameless = false
  @State private var asked: MenuQuestion?
  /// Whose comments are open to write: a row's id, or "overall".
  @State private var commenting: String?
  @FocusState private var focus: EditorFocus?

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if isWindow, !shown.hint.isEmpty { FormNote(hint: shown.hint) }
      RubricCard(label: Labels.blankRubric) {
        name
        style
      } buttons: {
        Button(Shared.cancel, action: cancel)
        Button(Labels.saveRubric) {
          focus = nil
          if isEmpty { (isNameless, focus) = (true, .name) } else { save() }
        }
        .buttonStyle(.borderedProminent)
      } content: {
        HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
          Text(Labels.wholeScores).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          EditorTags(tags: shown.tags, row: "", isWindow: isWindow, act: act) { EmptyView() }
        }
        .padding(.horizontal, Look.space4)
        .padding(.vertical, Look.space2)
        EditorGrid(
          shown: shown, isWindow: isWindow, act: act, remove: remove, commenting: $commenting, focus: $focus)
      } foot: {
        foot
      }
    }
    .modifier(AsksFirst(asked: $asked))
    .onAppear { if isWindow { focus = .name } }
    // A row or a level just added has the keyboard, with its name chosen to type over.
    .onChange(of: shown.rows.count) { was, now in if now > was, let row = shown.rows.last { focus = .row(row.id) } }
    .onChange(of: shown.heads.count) { was, now in
      if now > was, let new = shown.heads.first(where: { $0.name == "New Level" }) { focus = .level(new.key) }
    }
  }

  private var name: some View {
    FormText(
      label: Labels.rubricName, saved: shown.name, prompt: isNameless ? Labels.needsName : Labels.nameRubric
    ) { act(.name($0)) }
    .labelsHidden()
    .textFieldStyle(.roundedBorder)
    .fontWeight(.semibold)
    .focused($focus, equals: .name)
    .frame(width: 260)
    .overlay {
      if isNameless, isEmpty { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.score1Text) }
    }
  }

  private var style: some View {
    Picker(
      Labels.style,
      selection: Binding {
        shown.style
      } set: {
        act(.style($0))
      }
    ) {
      Text("Standard").tag(Door.RubricStyle.standard)
      Text("Advanced").tag(Door.RubricStyle.advanced)
      Text("Single-Point").tag(Door.RubricStyle.singlePoint)
    }
    .pickerStyle(.segmented).labelsHidden().fixedSize()
  }

  private var isEmpty: Bool { shown.name.trimmingCharacters(in: .whitespaces).isEmpty }

  @ViewBuilder private var foot: some View {
    FormWords(words: Labels.addCriterion) { act(.addRow) }
    if shown.hasFromCompetency {
      TagButton(name: Labels.fromCompetency, row: "new", isWindow: isWindow) { act(.fromCompetency($0)) }
    }
    if commenting != "overall" { FormWords(words: Labels.addOverall) { commenting = "overall" } }
  }

  private func remove(_ row: Door.RowId) {
    Task {
      guard let ask = await removeAsk(row) else { return act(.removeRow(row)) }
      let question = Rules.Question.of(title: ask.title, message: ask.message, yes: ask.yes, isDanger: true)
      asked = MenuQuestion(question: question) { act(.removeRow(row)) }
    }
  }
}

/// Where the keyboard is in the editor.
enum EditorFocus: Hashable {
  case name
  case row(Door.RowId)
  case level(Double)
  case words(Door.RowId, Double)
}

extension Rules.RubricAct {
  private init(_ does: Rules.RubricDoes, row: String = "", level: Double = 0, at: Int = 0, text: String = "") {
    self.init(does: does, row: row, level: level, at: Double(at), text: text)
  }

  static func name(_ text: String) -> Self { Self(.name, text: text) }
  static func style(_ style: Door.RubricStyle) -> Self { Self(.style, text: style.rawValue) }
  static let addRow = Self(.addRow)
  static let addLevel = Self(.addLevel)
  static func fromCompetency(_ tag: Door.LinkedTagId) -> Self { Self(.fromCompetency, text: tag.rawValue) }
  static func tag(_ tag: Door.LinkedTagId, on row: String, _ isOn: Bool) -> Self {
    Self(isOn ? .tag : .untag, row: row, text: tag.rawValue)
  }
  static func removeRow(_ row: Door.RowId) -> Self { Self(.removeRow, row: row.rawValue) }
  static func row(_ does: Rules.RubricDoes, _ row: Door.RowId, level: Double = 0, at: Int = 0, _ text: String = "")
    -> Self
  { Self(does, row: row.rawValue, level: level, at: at, text: text) }
  static func overall(_ at: Int, _ text: String) -> Self { Self(.overall, at: at, text: text) }
  static func level(_ does: Rules.RubricDoes, _ level: Double, _ text: String = "") -> Self {
    Self(does, level: level, text: text)
  }
}
