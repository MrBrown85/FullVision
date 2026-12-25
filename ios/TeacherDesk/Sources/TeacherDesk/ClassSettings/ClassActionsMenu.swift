import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.ClassSettingsLabels

/// The ⋯ beside Open Gradebook (features/class-settings/web/ClassActions.tsx).
struct ClassActionsMenu: View {
  let desk: Desk
  let classId: Door.ClassId
  let talk: SettingsTalk
  @State private var menu: Rules.ClassMenu?
  @State private var asked: Rules.DuplicateBox?
  @State private var isMaking = false
  @Environment(\.savePanel) private var savePanel

  var body: some View {
    HStack(spacing: Look.space2) {
      if isMaking { Hint(Labels.makingCopy) }
      if let menu {
        Menu(Labels.classActions, systemImage: "ellipsis") {
          ForEach(menu.actions) { action in
            if action.startsGroup { Divider() }
            Button(action.name, systemImage: icon(action.icon), role: action.isDanger ? .destructive : nil) {
              Task { await act(action.id) }
            }
          }
          if !menu.note.isEmpty {
            Divider()
            Text(menu.note)
          }
        }
        .labelStyle(.iconOnly)
        .menuIndicator(.hidden)
        .fixedSize()
        .help(Labels.classActions)
      }
    }
    .disabled(isMaking)
    .task(id: desk.version) {
      let now = try? await desk.door.rules.readClassMenu(classId)
      if !Task.isCancelled { menu = now ?? nil }
    }
    .sheet(item: $asked) { asked in DuplicateClass(asked: asked) { block in Task { await duplicate(block) } } }
  }

  private func icon(_ icon: Rules.ActionIcon) -> String {
    switch icon {
    case .copy: "doc.on.doc"
    case .download: "square.and.arrow.down"
    case .archive: "archivebox"
    case .trash: "trash"
    }
  }

  private func act(_ id: Rules.ClassActionId) async {
    switch id {
    case .duplicate:
      if (try? await desk.door.needsConnection()) == true { return talk.say(Labels.needsConnection) }
      asked = (try? await desk.door.rules.askDuplicate(classId)) ?? nil
    case .backup:
      guard let file = (try? await desk.door.classBackup(classId)) ?? nil else { return talk.say(Labels.cantBackUpYet) }
      await savePanel.save(file.name, Data(file.text.utf8))
    // This class stays on screen, though another becomes the open one.
    case .archive: _ = try? await desk.door.setArchived(classId, archived: true)
    case .unarchive: _ = try? await desk.door.setArchived(classId, archived: false)
    case .delete: await delete()
    }
  }

  /// Asks, then deletes it. The class stays when the server says no.
  func delete() async {
    let (desk, classId, talk) = (desk, classId, talk)
    await talk.ask(try await desk.door.rules.askClassDeleted(classId), isDanger: true) {
      guard (try? await desk.door.deleteClass(classId)) == true else { return talk.say(Labels.deleteFailed) }
      let left = ((try? await desk.door.rules.readClassRows()) ?? []).map(\.details.id).filter { $0 != classId }
      let open = desk.classId.flatMap { left.contains($0) ? $0 : nil } ?? left.first
      desk.place = open.map { .classSettings($0, tab: "details") } ?? .page(.dashboard)
    }
  }

  private func duplicate(_ block: String) async {
    (isMaking, desk.classSettings.isMaking) = (true, true)
    defer { (isMaking, desk.classSettings.isMaking) = (false, false) }
    guard let made = try? await desk.door.duplicateClass(classId, block: block) else {
      return talk.say(Labels.notMade)
    }
    talk.say((try? await desk.door.rules.newClassSaid(made)) ?? "")
    if let id = made.classId { desk.place = .classSettings(id, tab: "details") }
  }
}

extension Rules.DuplicateBox: @retroactive Identifiable {
  public var id: String { title }
}

private struct DuplicateClass: View {
  let asked: Rules.DuplicateBox
  let yes: (String) -> Void
  @State private var block = ""
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(asked.title).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      Hint(asked.words)
      Text(asked.blockLabel).fontWeight(.medium)
      BlockBox(name: asked.blockLabel, blocks: asked.blocks, block: $block)
      HStack {
        Spacer(minLength: 0)
        Button(Labels.cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(asked.yes) {
          dismiss()
          yes(block)
        }
        .keyboardShortcut(.defaultAction)
      }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(width: 520)
  }
}

/// None, a school's lettered blocks, or a label typed beside them (features/class-settings/web/BlockPicker.tsx).
struct BlockBox: View {
  let name: String
  let blocks: [Rules.BlockChoice]
  @Binding var block: String

  var body: some View {
    let isListed = blocks.contains { $0.id == block }
    HStack(spacing: Look.space3) {
      Picker(name, selection: $block) { ForEach(blocks) { Text($0.name).tag($0.id) } }
        .pickerStyle(.segmented).labelsHidden().fixedSize()
      TextField(
        Labels.otherBlock,
        text: Binding {
          isListed ? "" : block
        } set: {
          if $0 != (isListed ? "" : block) { block = String($0.prefix(24)) }
        }, prompt: Text(Labels.otherBlockExample)
      )
      .labelsHidden().textFieldStyle(.roundedBorder).frame(maxWidth: 220)
    }
  }
}

/// Restore Class from Backup. The class opens as soon as it is on this Mac; a refusal takes it away again
/// (features/class-settings/web/RestoreBox.tsx).
struct RestoreClass: View {
  let desk: Desk
  @State private var about = ""
  @State private var text = ""
  @State private var shown: Rules.BackupShown?
  @State private var name = ""
  @State private var problem = ""
  @State private var isChoosing = false
  @State private var isBusy = false
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.restoreTitle).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      Hint(about)
      HStack {
        Text(Labels.backupFile).fontWeight(.medium)
        Button(Labels.chooseFile) { isChoosing = true }
      }
      if !problem.isEmpty { Text(problem).foregroundStyle(Look.danger) }
      if let shown {
        Text(shown.line)
        if !shown.read.hasSettings { Notice { Text(Labels.oldBackup) } }
        TextField(Labels.className, text: $name.cut(to: 120), prompt: Text(Labels.className))
          .labelsHidden().textFieldStyle(.roundedBorder)
      }
      HStack {
        Spacer(minLength: 0)
        Button(Labels.cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(Labels.restoreYes) { Task { await restore() } }
          .keyboardShortcut(.defaultAction)
          .disabled(shown == nil || isBusy)
      }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(width: 520)
    .task { about = (try? await desk.door.rules.restoreSays()) ?? "" }
    .fileImporter(isPresented: $isChoosing, allowedContentTypes: [.json]) { chosen in
      if case .success(let file) = chosen { Task { await take(file) } }
    }
    .dropDestination(for: URL.self) { files, _ in
      guard let file = files.first, file.isFileURL else { return false }
      Task { await take(file) }
      return true
    }
  }

  private func take(_ file: URL) async {
    let isOpen = file.startAccessingSecurityScopedResource()
    defer { if isOpen { file.stopAccessingSecurityScopedResource() } }
    text = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
    guard let read = try? await desk.door.rules.lookAtBackup(text) else { return }
    problem = read.read.problem ?? ""
    (shown, name) = read.read.problem == nil ? (read, read.read.name) : (nil, "")
  }

  private func restore() async {
    isBusy = true
    defer { isBusy = false }
    let rules = desk.door.rules
    guard let restored = try? await rules.restoreBackup(text, typed: name), let id = restored.classId else {
      return problem = Labels.cantRestore
    }
    dismiss()
    desk.classSettings.says = "Restored \(restored.name)."
    desk.place = .classSettings(id, tab: "details")
    // Refused, the class is taken away again.
    guard (try? await rules.wasRestoreTaken()) == false else { return }
    desk.classSettings.says = "Couldn’t restore \(restored.name). The backup file is unchanged; try again."
    if let open = desk.classId { desk.place = .classSettings(open, tab: "details") }
  }
}
