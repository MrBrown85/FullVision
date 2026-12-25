import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// The competencies a row scores, or the whole rubric does, each to take off, and + Competency.
struct EditorTags: View {
  let tags: [Rules.EditorTag]
  /// A row's id, or '' for the whole rubric.
  let row: String
  let isWindow: Bool
  let act: (Rules.RubricAct) -> Void

  var body: some View {
    Wrapping(across: Look.space1, down: Look.space1) {
      ForEach(tags) { tag in
        Button {
          act(.tag(tag.id, on: row, false))
        } label: {
          HStack(spacing: Look.space1) {
            Text(tag.name).lineLimit(1)
            Image(systemName: "xmark").imageScale(.small)
          }
          .font(.system(size: Look.textXs, weight: .semibold))
          .foregroundStyle(Look.link)
          .padding(.horizontal, 6)
          .frame(height: 22)
          .background(Look.activeLight, in: .rect(cornerRadius: Look.radiusSm))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(Shared.remove) \(tag.name)")
      }
      TagButton(name: Labels.addCompetency, row: row, isWindow: isWindow) { act(.tag($0, on: row, true)) }
        .buttonStyle(.plain)
        .foregroundStyle(Look.link)
    }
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
    Button(name) { isOpen = true }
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
    VStack(alignment: .leading, spacing: 2) {
      ForEach(groups, id: \.name) { group in
        Text(group.name).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
          .padding(.top, Look.space1)
        ForEach(group.tags) { tag in
          Button {
            take(tag.id)
          } label: {
            Text("\(Text(tag.code).bold()) \(tag.name)")
              .frame(maxWidth: .infinity, alignment: .leading)
              .padding(4)
              .background(
                tags.indices.contains(at) && tags[at].id == tag.id ? Look.activeLight : .clear,
                in: .rect(cornerRadius: Look.radiusXs)
              )
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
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
