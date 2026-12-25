import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Every class, in block order, with the archived ones under their own heading. It takes the student list's place while
/// Class Settings is open.
struct ClassSettingsList: View {
  let classId: Door.ClassId
  let tab: String
  @Environment(Desk.self) private var desk
  @State private var rows: [Rules.ClassRow] = []
  @State private var isRestoring = false

  /// The tab that is New Class: no class's own.
  static let new = "new"

  var body: some View {
    let archived = rows.filter(\.details.archived)
    let isNew = tab == ClassSettingsList.new
    let chosen = Binding<Door.ClassId?> {
      isNew ? nil : classId
    } set: {
      if let id = $0 { desk.place = .classSettings(id, tab: isNew ? "details" : tab) }
    }
    List(selection: chosen) {
      Section(Labels.classes) { ForEach(rows.filter { !$0.details.archived }, id: \.details.id, content: row) }
      if !archived.isEmpty { Section(Labels.archived) { ForEach(archived, id: \.details.id, content: row) } }
    }
    .listStyle(.sidebar)
    .safeAreaInset(edge: .bottom, spacing: 0) {
      HStack {
        Button(Labels.newClass) { desk.place = .classSettings(classId, tab: ClassSettingsList.new) }
        Spacer()
        Button(Labels.restore) { isRestoring = true }
      }
      .buttonStyle(.link)
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.link)
      .padding(.horizontal, Look.space4)
      .padding(.vertical, Look.space2)
    }
    .task(id: desk.version) {
      if let now = try? await desk.door.rules.readClassRows(), !Task.isCancelled, rows != now { rows = now }
    }
    .sheet(isPresented: $isRestoring) { RestoreClass(desk: desk) }
  }

  private func row(_ row: Rules.ClassRow) -> some View {
    HStack(spacing: Look.space2) {
      Text(row.badge)
        .font(.system(size: Look.text2xs, weight: .bold, design: .monospaced))
        .foregroundStyle(Look.onFill)
        .frame(width: 28, height: 28)
        .background(Look.colour(row.details.colour), in: .circle)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 1) {
        Text(row.details.name).font(.system(size: Look.textBase, weight: .medium)).lineLimit(1)
        Text(row.line).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).lineLimit(1)
      }
    }
    .padding(.vertical, 2)
    .accessibilityElement(children: .combine)
  }
}

/// The same classes in a menu, while the list is shut.
struct ClassSettingsMenu: View {
  let classId: Door.ClassId
  let tab: String
  @Environment(Desk.self) private var desk
  @State private var rows: [Rules.ClassRow] = []

  var body: some View {
    let chosen = Binding {
      classId
    } set: {
      desk.place = .classSettings($0, tab: tab)
    }
    Picker(Labels.classes, selection: chosen) {
      ForEach(rows, id: \.details.id) { Text($0.details.name).tag($0.details.id) }
    }
    .labelsHidden()
    .fixedSize()
    .task(id: desk.version) {
      if let now = try? await desk.door.rules.readClassRows(), !Task.isCancelled { rows = now }
    }
  }
}
