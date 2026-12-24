import AppKit
import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.GraderLabels

/// The members of a group where each hands in their own, to see each one's.
struct WhoseWork: View {
  let shown: Rules.GraderShown
  let grader: Grader

  var body: some View {
    if let whose = shown.work?.whose, !whose.isEmpty {
      Picker(
        Labels.studentWork,
        selection: Binding {
          shown.workCell.studentId
        } set: {
          grader.showWork(of: $0)
        }
      ) {
        ForEach(whose, id: \.studentId) { Text($0.name).tag($0.studentId) }
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      .fixedSize()
      .frame(maxWidth: .infinity)
    }
  }
}

/// What is said of the work, Add Work with nothing in, what else came in, and the student's note with it.
struct UnderWork: View {
  let shown: Rules.GraderShown
  let grader: Grader

  var body: some View {
    VStack(spacing: Look.space3) {
      if let side = shown.work {
        if !side.said.isEmpty {
          WorkSaid(words: side.said, again: side.offersAgain ? { grader.work.tryAgain() } : nil)
        }
        if let add = side.add { AddWorkCard(cell: shown.workCell, add: add, grader: grader).id(shown.workCell) }
        ForEach(side.files) { file in
          onPaper {
            Label(file.what, systemImage: "doc").font(.system(size: Look.textMd, weight: .semibold))
              .accessibilityAddTraits(.isHeader)
            Text(file.line).font(.system(size: Look.textBase)).foregroundStyle(Look.text2)
            Download(
              classId: shown.workCell.classId, id: file.id, words: file.button, failed: Labels.fileFailed,
              door: grader.desk.door)
          }
        }
        if !side.links.isEmpty { links(side.links) }
        if let note = side.note {
          onPaper {
            Text(note.title).font(.system(size: Look.textSm, weight: .semibold)).accessibilityAddTraits(.isHeader)
            Text(note.text).font(.system(size: Look.textBase)).textSelection(.enabled)
          }
        }
      } else if !shown.noWork.isEmpty {
        WorkSaid(words: shown.noWork, again: nil)
      }
    }
    .foregroundStyle(Look.text)
    .frame(maxWidth: .infinity)
  }

  private func onPaper(@ViewBuilder _ parts: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: Look.space2, content: parts)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(Look.space4)
      .modifier(Paper())
  }

  private func links(_ links: [Door.WorkLink]) -> some View {
    onPaper {
      Text(links.count == 1 ? Labels.sentLink : Labels.links).font(.system(size: Look.textMd, weight: .semibold))
        .accessibilityAddTraits(.isHeader)
      ForEach(links, id: \.address) { link in
        if let address = URL(string: link.address) {
          HStack(spacing: Look.space2) {
            Link(link.name, destination: address).help(link.address)
            Text(link.site).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          }
        }
      }
    }
  }
}

/// A button that saves a file where the teacher says, and says so when it can't be had.
struct Download: View {
  let classId: Door.ClassId
  let id: Door.HandInId
  let words: String
  let failed: String
  let door: Door
  @State private var isOpening = false
  @State private var hasFailed = false
  @Environment(\.savePanel) private var panel

  var body: some View {
    Button(hasFailed ? failed : words, systemImage: "arrow.down.to.line") {
      isOpening = true
      Task {
        hasFailed = await !save()
        isOpening = false
      }
    }
    .disabled(isOpening)
    .fixedSize()
  }

  private func save() async -> Bool {
    guard let file = (try? await door.openFile(classId, id: id)) ?? nil, let data = await bytes(file) else {
      return false
    }
    await panel.save(file.name, data)
    return true
  }

  /// One held here, or one the server lets be had for a minute.
  private func bytes(_ file: Door.FileToSave) async -> Data? {
    if let here = door.take(file.address) { return here }
    guard let address = URL(string: file.address), address.scheme == "https",
      let (data, answer) = try? await URLSession.shared.data(from: address),
      (answer as? HTTPURLResponse)?.statusCode == 200
    else { return nil }
    return data
  }
}

/// The Word file a writing came from, where it is kept.
struct WordFile: View {
  let cell: Door.Cell
  let id: Door.HandInId
  let door: Door
  @State private var isKept = false

  var body: some View {
    Group {
      if isKept {
        Download(classId: cell.classId, id: id, words: Labels.downloadWord, failed: Labels.wordFailed, door: door)
      }
    }
    .task { isKept = (try? await door.hasWordFile(cell, id: id)) ?? false }
  }
}

/// With nothing in: files to add for the student, and a level for each empty row of work graded from paper
/// (features/grader/web/pane/AddWork.tsx). Files can be dropped on it too.
private struct AddWorkCard: View {
  let cell: Door.Cell
  let add: Rules.AddWork
  let grader: Grader
  @State private var isChoosing = false
  @State private var isBusy = false
  @State private var isOver = false
  /// Why none of the files went in. It is this student's page's alone.
  @State private var said = ""

  var body: some View {
    VStack(spacing: Look.space3) {
      Text(add.title).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Text(Labels.addWorkHint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      Button(isBusy ? Labels.adding : Labels.chooseFiles) { isChoosing = true }.disabled(isBusy)
      if !said.isEmpty { Text(said).font(.system(size: Look.textSm)).foregroundStyle(Look.danger).spoken(said) }
      if !add.setTo.isEmpty {
        Text(Labels.fromPaper).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Menu(add.setTo) {
          ForEach(add.levels, id: \.level) { each in
            Button(each.name) { grader.act(cell) { try await $0.setToPicked($1, level: each.level) } }
          }
        }
        .fixedSize()
      }
    }
    .padding(Look.space5)
    .frame(maxWidth: .infinity)
    .modifier(Paper())
    .overlay { if isOver { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active, lineWidth: 2) } }
    .dropDestination(for: URL.self) { files, _ in
      put(files)
      return !isBusy
    } isTargeted: {
      isOver = $0
    }
    .fileImporter(
      isPresented: $isChoosing, allowedContentTypes: GraderFiles.takes, allowsMultipleSelection: true
    ) { picked in
      if case .success(let files) = picked { put(files) }
    }
  }

  private func put(_ files: [URL]) {
    guard !isBusy, !files.isEmpty else { return }
    (isBusy, said) = (true, "")
    Task {
      said = await GraderFiles.add(files, for: cell, grader.desk.door, grader.desk.resources)
      isBusy = false
    }
  }
}
