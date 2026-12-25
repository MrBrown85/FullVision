import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.WorkGroupsLabels

/// The pairs or groups on a piece of work, any time after it is made (features/work-groups/web/ChangeGroups.tsx). Nothing is
/// saved until Save Groups, and one that couldn't be saved stays open as it was.
struct ChangeGroups: View {
  let classId: Door.ClassId
  let assessmentId: Door.AssessmentId
  /// The group students made that the teacher came to change.
  let asked: String?
  let close: () -> Void
  @Environment(Desk.self) private var desk
  @Environment(\.accessibilityReduceMotion) private var isStill
  @State private var shown: Rules.TeamsNow?
  @State private var held: Door.StudentId?
  @State private var over: String?
  @State private var isSaving = false

  private static let type = UTType(importedAs: "ca.fullvision.moved-student")
  private static let ways: [(Door.TeamWay, String)] = [(.individual, "Individual"), (.pair, "Pair"), (.group, "Group")]

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if let shown {
        HStack {
          Text(Labels.changeGroups).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
          Spacer()
          Picker(
            Labels.way,
            selection: Binding {
              shown.way
            } set: { way in
              change { try await $0.teamWaySet(way) }
            }
          ) { ForEach(Self.ways, id: \.0) { Text($1).tag($0) } }
          .pickerStyle(.segmented).labelsHidden().fixedSize()
        }
        Text(shown.about).foregroundStyle(Look.text2)
        notes(shown.notes)
        ScrollView {
          LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 210), spacing: Look.space3, alignment: .top)], spacing: Look.space3
          ) { ForEach(shown.columns, id: \.at, content: column) }
          .animation(.easeOut(duration: isStill ? 0 : 0.2), value: shown.columns)
        }
        foot
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .padding(Look.space5)
    .frame(width: 1040, height: 640)
    .onExitCommand(perform: close)
    .task {
      let now = try? await desk.door.rules.changeOpened(classId, assessmentId: assessmentId, asked: asked)
      if let now = now ?? nil { shown = now } else { close() }
    }
  }

  private var foot: some View {
    HStack {
      Button(Labels.newGroup, systemImage: "plus") { change { try await $0.teamAdded() } }
      Spacer()
      Button(Labels.cancel, action: close)
      Button(Labels.saveGroups, systemImage: "checkmark") {
        isSaving = true
        Task {
          if (try? await desk.door.rules.teamsSaved()) == true { close() }
          isSaving = false
        }
      }
      .buttonStyle(.borderedProminent)
      .disabled(isSaving)
    }
  }

  @ViewBuilder private func notes(_ notes: [Rules.TeamNote]) -> some View {
    if !notes.isEmpty {
      VStack(alignment: .leading, spacing: Look.space1) {
        ForEach(notes, id: \.self) {
          Text("\(Text($0.who).bold()) \($0.words)").fixedSize(horizontal: false, vertical: true)
        }
      }
      .padding(Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.bg, in: .rect(cornerRadius: Look.radius))
      .spoken(notes.map { "\($0.who) \($0.words)" }.joined(separator: " "))
    }
  }

  private func column(_ team: Rules.TeamColumn) -> some View {
    let isLit = over == team.at || team.isAsked
    return VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        Text(team.name).bold().accessibilityAddTraits(.isHeader)
        Text("\(team.members.count)").foregroundStyle(Look.text2)
      }
      if team.isTheirs {
        Text(Labels.madeByStudents).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.link)
      }
      ForEach(team.members, id: \.id) { member($0, in: team) }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, minHeight: 90, alignment: .topLeading)
    .background {
      RoundedRectangle(cornerRadius: Look.radius).fill(over == team.at ? Look.activeLight : Look.surface)
        .strokeBorder(isLit ? Look.active : Look.border, lineWidth: isLit ? 2 : 1)
    }
    .onDrop(
      of: [Self.type],
      isTargeted: Binding {
        over == team.at
      } set: {
        over = $0 ? team.at : over == team.at ? nil : over
      }
    ) { _ in
      guard let student = held, !team.members.contains(where: { $0.id == student }) else { return false }
      held = nil
      change { try await $0.teamMoved(student, to: team.at) }
      return true
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(team.name)
  }

  /// A graded one stays where they are.
  private func member(_ one: Rules.TeamMember, in team: Rules.TeamColumn) -> some View {
    HStack(spacing: Look.space2) {
      Text(one.name).lineLimit(1).help(one.name)
      Spacer(minLength: 0)
      if !one.sent.isEmpty { Text(one.sent).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).fixedSize() }
      if !one.isHeld {
        Menu {
          ForEach(team.moves, id: \.to) { move in
            Button(move.name) { change { try await $0.teamMoved(one.id, to: move.to) } }
          }
        } label: {
          Image(systemName: "ellipsis")
        }
        .menuStyle(.button).buttonStyle(.borderless).menuIndicator(.hidden).fixedSize()
        .accessibilityLabel("Move \(one.name) To…")
      }
    }
    .padding(.horizontal, Look.space2)
    .frame(minHeight: 28)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
    .opacity(one.isHeld ? 0.7 : 1)
    .onDrag {
      guard !one.isHeld else { return NSItemProvider() }
      held = one.id
      return WorkDrop.marked(Self.type)
    }
  }

  private func change(_ does: @escaping (Rules) async throws -> Rules.TeamsNow?) {
    Task { if let now = (try? await does(desk.door.rules)) ?? nil { shown = now } }
  }
}
