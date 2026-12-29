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
    VStack(spacing: 0) {
      HStack {
        Text(Labels.classes).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Spacer(minLength: Look.space2)
        Button(Labels.newClass) { desk.place = .classSettings(classId, tab: ClassSettingsList.new) }
          .buttonStyle(.tinted)
      }
      .padding(EdgeInsets(top: Look.space3, leading: Look.space5, bottom: Look.space3, trailing: Look.space3))
      .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 0) {
          if isNew || desk.classSettings.isMaking {
            ClassLine(badge: "+", colour: Look.text2, name: Labels.newClassName, line: Labels.makingCopy, isOn: true)
          }
          ForEach(rows.filter { !$0.details.archived }, id: \.details.id, content: row)
          if !archived.isEmpty {
            Text(Labels.archived)
              .font(.system(size: Look.textXs, weight: .semibold))
              .foregroundStyle(Look.text2)
              .accessibilityAddTraits(.isHeader)
              .padding(EdgeInsets(top: Look.space3, leading: Look.space3, bottom: Look.space1, trailing: Look.space3))
              .frame(maxWidth: .infinity, alignment: .leading)
              .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
              .padding(.top, Look.space2)
            ForEach(archived, id: \.details.id, content: row)
          }
        }
        .padding(Look.space2)
      }
      RestoreLine { isRestoring = true }
    }
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .task(id: desk.version) {
      if let now = try? await desk.door.rules.readClassRows(), !Task.isCancelled, rows != now { rows = now }
    }
    .box(isPresented: $isRestoring) { RestoreClass(desk: desk) }
  }

  private func row(_ row: Rules.ClassRow) -> some View {
    let (id, isNew) = (row.details.id, tab == ClassSettingsList.new)
    return ClassLine(
      badge: row.badge, colour: Look.colour(row.details.colour), name: row.details.name, line: row.line,
      isOn: !isNew && id == classId
    ) { desk.place = .classSettings(id, tab: isNew ? "details" : tab) }
  }
}

/// A class in the list: tinted under the pointer, and in blue while it is the one on screen (ClassList.module.css).
private struct ClassLine: View {
  let badge: String
  let colour: Color
  let name: String
  let line: String
  let isOn: Bool
  var press: () -> Void = {}
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      HStack(spacing: Look.space2) {
        Text(badge)
          .font(.system(size: Look.text2xs, weight: .bold, design: .monospaced))
          .foregroundStyle(Look.onFill)
          .frame(width: 28, height: 28)
          .background(colour, in: .circle)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 0) {
          Text(name)
            .font(.system(size: Look.textBase, weight: isOn ? .semibold : .medium))
            .foregroundStyle(isOn ? Look.link : Look.text)
          Text(line).font(.system(size: Look.textXs)).monospacedDigit().foregroundStyle(Look.text2)
        }
        .lineLimit(1)
        Spacer(minLength: 0)
      }
      .padding(.vertical, Look.space2)
      .padding(.horizontal, Look.space3)
      .background(fill, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .animation(Look.easeOut(Look.durationMicro), value: isOver)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }

  private var fill: Color { isOn ? Look.activeLight : isOver ? Look.overlayHover : .clear }
}

private struct RestoreLine: View {
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      Text(Labels.restore)
        .font(.system(size: Look.textSm))
        .foregroundStyle(isOver ? Look.link : Look.text2)
        .padding(.vertical, Look.space3)
        .frame(maxWidth: .infinity)
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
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
    HousePicker(Labels.classes, selection: chosen) {
      ForEach(rows, id: \.details.id) { row in
        Text([row.details.block, row.details.name].filter { !$0.isEmpty }.joined(separator: " · "))
          .tag(row.details.id)
      }
    }
    .labelsHidden()
    .fixedSize()
    .task(id: desk.version) {
      if let now = try? await desk.door.rules.readClassRows(), !Task.isCancelled { rows = now }
    }
  }
}
