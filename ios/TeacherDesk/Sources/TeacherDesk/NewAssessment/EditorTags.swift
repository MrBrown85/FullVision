import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// The competencies a row scores, or the whole rubric does, each to take off, and + Competency.
struct EditorTags<More: View>: View {
  let tags: [Rules.EditorTag]
  /// A row's id, or '' for the whole rubric.
  let row: String
  let isWindow: Bool
  let act: (Rules.RubricAct) -> Void
  /// What comes after + Competency, on the same lines.
  @ViewBuilder let more: More

  var body: some View {
    Wrapping(across: Look.space2, down: Look.space1) {
      ForEach(tags) { TagTaken(tag: $0, isNarrow: !row.isEmpty) { act(.tag($0, on: row, false)) } }
      TagButton(name: Labels.addCompetency, row: row, isWindow: isWindow) { act(.tag($0, on: row, true)) }
      more
    }
  }
}

/// A competency already there, with a × to take it off.
private struct TagTaken: View {
  let tag: Rules.EditorTag
  /// On a row, where its words shorten to the column.
  let isNarrow: Bool
  let remove: (Door.LinkedTagId) -> Void
  @State private var isOver = false

  var body: some View {
    HStack(spacing: 5) {
      Text(tag.name).lineLimit(1)
      Button {
        remove(tag.id)
      } label: {
        Image(systemName: "xmark").font(.system(size: 9, weight: .semibold))
          .foregroundStyle(isOver ? Look.text : Look.text3)
          .frame(width: 22, height: 22)
          .background(isOver ? Look.overlayPressed : .clear, in: .rect(cornerRadius: Look.radiusXs))
          .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .onHover { isOver = $0 }
      .accessibilityLabel("\(Shared.remove) \(tag.name)")
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
    .padding(.leading, 9)
    .padding(.trailing, 2)
    .frame(height: 26)
    .background(Look.overlayHover, in: .rect(cornerRadius: Look.radiusXs))
    .frame(maxWidth: isNarrow ? RubricLines.first - 2 * Look.space3 : 300)
    .fixedSize(horizontal: !isNarrow, vertical: true)
    .help(tag.name)
  }
}

/// Opens a list to find a competency in, by its code or words. ↑ and ↓ move, and Return takes the one there.
struct TagButton: View {
  let name: String
  let row: String
  let isWindow: Bool
  let pick: (Door.LinkedTagId) -> Void
  @Environment(Desk.self) private var desk
  @State private var isOpen = false
  @State private var search = ""
  @State private var groups: [Rules.RubricTagGroup] = []
  @State private var at = 0
  @FocusState private var isIn: Bool

  var body: some View {
    FormWords(words: name) { isOpen = true }
      .popover(isPresented: $isOpen, arrowEdge: .bottom) {
        VStack(alignment: .leading, spacing: Look.space2) {
          TextField(Labels.competencies, text: $search, prompt: Text(Labels.findExample))
            .textFieldStyle(.roundedBorder)
            .focused($isIn)
            .onKeyPress(.downArrow) { step(1) }
            .onKeyPress(.upArrow) { step(-1) }
            .onSubmit { if tags.indices.contains(at) { take(tags[at].id) } }
          ScrollView { list }.frame(height: 280)
        }
        .padding(Look.space3)
        .frame(width: 320)
        .onAppear { (isIn, search, at) = (true, "", 0) }
        .task(id: search) {
          let found = try? await desk.door.rules.rubricTagGroups(isWindow, row: row, search: search)
          if !Task.isCancelled, let found { (groups, at) = (found, 0) }
        }
      }
  }

  private var tags: [Rules.RubricTagChoice] { groups.flatMap(\.tags) }

  private var list: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(groups, id: \.name) { group in
        ListHeading(words: group.name)
        ForEach(group.tags) { tag in
          ListLine(isLit: tags.indices.contains(at) && tags[at].id == tag.id) {
            take(tag.id)
          } content: {
            Text("\(Text(tag.code).bold()) \(tag.name)")
          }
        }
      }
      if groups.isEmpty { Text(Labels.noMatch).foregroundStyle(Look.text2) }
    }
  }

  private func step(_ by: Int) -> KeyPress.Result {
    at = min(max(0, at + by), max(0, tags.count - 1))
    return .handled
  }

  private func take(_ tag: Door.LinkedTagId) {
    isOpen = false
    pick(tag)
  }
}
