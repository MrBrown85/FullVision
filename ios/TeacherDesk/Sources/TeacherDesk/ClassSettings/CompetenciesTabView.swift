import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.ClassSettingsLabels

/// Competencies: the list in its folders, with the curriculum, How Folders Count and the courses beside it
/// (features/class-settings/web/CompetenciesTab.tsx).
struct CompetenciesTabView: View {
  @Bindable var model: CompetenciesModel
  let grade: String
  @State private var isChoosing = false
  @FocusState private var focus: CompetenciesModel.Box?
  @Environment(\.savePanel) private var savePanel

  var body: some View {
    ScrollView {
      if let now = model.now {
        Group {
          switch model.doing {
          case .list: list(now)
          case .select: SelectCompetencies(model: model, now: now)
          case .relink: RelinkView(model: model, courses: now.map.courses, grade: grade)
          case .review:
            if let asked = model.review { ReviewCompetencies(model: model, asked: asked) }
          }
        }
        .padding(.bottom, Look.space5)
        .disabled(!isMine)
      }
    }
    .reads(model.desk.version) { try await model.read() }
    .task { await model.load() }
    .task(id: model.classId) { isMine = (try? await model.desk.door.accessTo(model.classId)) == .manage }
    .onChange(of: focus) { left, _ in if let left { model.boxes.leave(left) } }
    .onDisappear { model.fresh = nil }
    .fileImporter(isPresented: $isChoosing, allowedContentTypes: [.commaSeparatedText, .plainText]) { chosen in
      if case .success(let file) = chosen { Task { await model.take(file) } }
    }
    .box(item: $model.showing) { WhereAppear(model: model, competency: $0) }
  }
  @State private var isMine = true

  private func list(_ now: Rules.MapNow) -> some View {
    BesideWhereItFits(from: 940, side: 320) {
      VStack(alignment: .leading, spacing: Look.space3) {
        bar(now)
        if !now.map.areFoldersOne, !now.map.folders.isEmpty { Hint(Labels.foldersOnlyGroup) }
        CompetencyList(model: model, now: now, focus: $focus)
      }
      CompetencySide(model: model, now: now, focus: $focus)
    }
  }

  private func bar(_ now: Rules.MapNow) -> some View {
    let hasAny = !now.map.competencies.isEmpty
    // The words over the buttons where both don't fit in a row.
    return Wrapping(across: Look.space3, down: Look.space2) {
      Hint(hasAny ? Labels.dragHint : Labels.noneHint)
      if hasAny {
        Button(Labels.select) {
          model.ticked = []
          model.doing = .select
        }
      }
      HouseMenu(Labels.importExport) {
        if hasAny {
          Button {
            Task { if let file = await model.file() { await savePanel.save(file.name, Data(file.text.utf8)) } }
          } label: {
            Text(Labels.exportCompetencies)
            Text(Labels.exportNote)
          }
        }
        Button {
          isChoosing = true
        } label: {
          Text(Labels.importCompetencies)
          Text(Labels.importNote)
        }
      }
      .fixedSize()
      Button(Labels.addFolder) { model.addFolder() }
      Button(Labels.addCompetency) { model.add() }.buttonStyle(.main)
    }
  }
}

/// Every competency among the folders, in the teacher's order (features/class-settings/web/CompetencyList.tsx).
private struct CompetencyList: View {
  let model: CompetenciesModel
  let now: Rules.MapNow
  let focus: FocusState<CompetenciesModel.Box?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if now.parts.isEmpty { Text(Labels.noneYet) }
      ForEach(now.parts, id: \.key) { part in
        if let folder = part.folder {
          FolderBox(model: model, now: now, part: part, folder: folder, focus: focus)
        } else {
          VStack(spacing: 6) { rows(part) }
        }
      }
      if now.isAllIn { DropHere(model: model, folder: nil, words: "\(Labels.ungrouped): \(Labels.allInFolders)") }
    }
  }

  private func rows(_ part: Rules.MapPart) -> some View {
    ForEach(part.rows, id: \.competency.id) {
      MapRowPart(model: model, now: now, row: $0, folder: nil, focus: focus)
    }
  }
}

/// A place to drop a competency: a folder with none, or for those in no folder.
struct DropHere: View {
  let model: CompetenciesModel
  let folder: Door.FolderId?
  let words: String
  @State private var isOver = false

  var body: some View {
    Hint(words)
      .padding(Look.space3)
      .frame(maxWidth: .infinity)
      .overlay {
        RoundedRectangle(cornerRadius: Look.radiusSm)
          .strokeBorder(isOver ? Look.active : Look.border, style: StrokeStyle(lineWidth: 1, dash: [4]))
      }
      .dropDestination(for: String.self) { ids, _ in
        guard let id = ids.first else { return false }
        model.press(CompetenciesModel.act(.place, [Door.CompetencyId(rawValue: id)], folder: folder))
        return true
      } isTargeted: {
        isOver = $0
      }
  }
}

/// A folder of competencies: its name and colour, whether it counts as one, and what is in it
/// (features/class-settings/web/FolderBox.tsx).
private struct FolderBox: View {
  let model: CompetenciesModel
  let now: Rules.MapNow
  let part: Rules.MapPart
  let folder: Door.MapFolder
  let focus: FocusState<CompetenciesModel.Box?>.Binding
  @State private var isColouring = false
  @State private var isOver = false

  var body: some View {
    let isOpen = !model.shut.contains(folder.id)
    VStack(alignment: .leading, spacing: 6) {
      head(isOpen).padding(.bottom, 2)
      if isColouring {
        Swatches(colours: now.colours, chosen: folder.colour) {
          model.press(CompetenciesModel.act(.folderColour, folder: folder.id, text: $0))
        }
      }
      if isOpen {
        if part.rows.isEmpty { DropHere(model: model, folder: folder.id, words: Labels.dragHere) }
        ForEach(part.rows, id: \.competency.id) {
          MapRowPart(model: model, now: now, row: $0, folder: folder.id, focus: focus)
        }
      }
    }
    .padding(.horizontal, Look.space3)
    .padding(.top, Look.space2)
    .padding(.bottom, isOpen ? Look.space3 : 0)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(isOver ? Look.active : Look.dividerSubtle) }
    .dropDestination(for: String.self) { ids, _ in
      guard let id = ids.first else { return false }
      model.press(CompetenciesModel.act(.place, [Door.CompetencyId(rawValue: id)], folder: folder.id))
      return true
    } isTargeted: {
      isOver = $0
      // It stays open, or it would shut again over a competency inside it.
      if $0 { model.shut.remove(folder.id) }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(folder.name)
  }

  private func head(_ isOpen: Bool) -> some View {
    HStack(spacing: Look.space2) {
      Image(systemName: isOpen ? "chevron.down" : "chevron.right")
        .foregroundStyle(Look.text2)
        .frame(width: 20, height: 20)
        .overlay {
          FoldButton(name: "\(Labels.folder): \(folder.name)", isOpen: isOpen) {
            if isOpen { model.shut.insert(folder.id) } else { model.shut.remove(folder.id) }
          }
        }
      Button {
        isColouring.toggle()
      } label: {
        Circle().fill(Look.colour(folder.colour)).frame(width: 14, height: 14)
      }
      .buttonStyle(.bare)
      .accessibilityLabel("\(Labels.colour): \(folder.name)")
      SavedField(model: model, box: .folder(folder.id), name: Labels.folderName, saved: folder.name, focus: focus)
        .fontWeight(.semibold)
      Text(part.count).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).fixedSize()
      if now.map.areFoldersOne {
        Toggle(
          Labels.countsAsOne,
          isOn: Binding {
            folder.isOne
          } set: {
            model.press(CompetenciesModel.act(.folderCounts, folder: folder.id, isOne: $0))
          }
        )
        .toggleStyle(.houseSwitch)
        .controlSize(.mini)
        .fixedSize()
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
        .accessibilityLabel("\(folder.name) \(Labels.countsAsOne)")
      }
      Button("\(Labels.deleteFolder): \(folder.name)", systemImage: "xmark") {
        model.press(CompetenciesModel.act(.dropFolder, folder: folder.id))
      }
      .labelStyle(.iconOnly)
      .buttonStyle(.quiet)
      .help(Labels.deleteFolder)
    }
  }
}

/// A box that saves as it is left. Escape puts the saved words back.
struct SavedField: View {
  let model: CompetenciesModel
  let box: CompetenciesModel.Box
  let name: String
  let saved: String
  var prompt = ""
  let focus: FocusState<CompetenciesModel.Box?>.Binding

  var body: some View {
    TextField(name, text: model.boxes.binding(to: box, saved: saved), prompt: Text(prompt.isEmpty ? name : prompt))
      .labelsHidden()
      .textFieldStyle(.house)
      .focused(focus, equals: box)
      .modifier(TakesNewBoxKeyboard(model: model, box: box, focus: focus))
      .onSubmit { model.boxes.leave(box) }
      .onExitCommand {
        model.boxes.putBack(box)
        focus.wrappedValue = nil
      }
      .accessibilityLabel(name)
  }
}

/// Just made, its box takes the keyboard once it is on screen. SwiftUI drops a request for a box it hasn't drawn yet, so
/// the box itself asks, and again until it has it or the teacher is in another.
struct TakesNewBoxKeyboard: ViewModifier {
  let model: CompetenciesModel
  let box: CompetenciesModel.Box
  let focus: FocusState<CompetenciesModel.Box?>.Binding

  func body(content: Content) -> some View {
    content.task(id: model.fresh == box) {
      guard model.fresh == box else { return }
      for _ in 0..<20 {
        focus.wrappedValue = box
        guard (try? await Task.sleep(for: .milliseconds(50))) != nil else { return }
        if focus.wrappedValue != nil { break }
      }
      if model.fresh == box { model.fresh = nil }
    }
  }
}

/// The colours a competency, a folder or a subject can have, and any other (features/class-settings/web/Swatches.tsx).
struct Swatches: View {
  let colours: [String]
  let chosen: String
  let choose: (String) -> Void
  /// The Mac's own colour panel tells every step of a drag: only where it stops is saved.
  @State private var picking: Color?

  var body: some View {
    HStack(spacing: 6) {
      ForEach(Array(colours.enumerated()), id: \.element) { at, colour in
        let isOn = colour == chosen.lowercased()
        Button {
          choose(colour)
        } label: {
          Circle().fill(Look.colour(colour)).frame(width: 18, height: 18)
            .padding(3)
            .overlay { Circle().strokeBorder(isOn ? Look.text : .clear, lineWidth: 2) }
        }
        .buttonStyle(.bare)
        .accessibilityLabel("\(Labels.colour) \(at + 1)")
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
      ColorPicker(
        Labels.otherColour,
        selection: Binding {
          picking ?? Look.colour(chosen)
        } set: {
          picking = $0
        }, supportsOpacity: false
      )
      .labelsHidden()
      .task(id: picking) {
        guard let picking else { return }
        try? await Task.sleep(for: .milliseconds(600))
        guard !Task.isCancelled, let solid = NSColor(picking).usingColorSpace(.sRGB) else { return }
        let parts = [solid.redComponent, solid.greenComponent, solid.blueComponent]
        choose("#" + parts.map { String(format: "%02x", Int(($0 * 255).rounded())) }.joined())
        self.picking = nil
      }
    }
  }
}
