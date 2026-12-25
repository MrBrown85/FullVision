import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// Where files are dropped or chosen for the class, and those waiting for a student (features/add-work/web/Tray.tsx).
struct WorkTray: View {
  private enum Choosing: Identifiable {
    case files, folder, scan
    var id: Self { self }
  }

  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  /// A strip over the students, not a column beside them.
  let isWide: Bool
  @State private var choosing: Choosing?
  @State private var isOpen = false

  var body: some View {
    let layout =
      isWide
      ? AnyLayout(HStackLayout(alignment: .top, spacing: Look.space4))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space4))
    layout {
      drop.frame(maxWidth: isWide ? 420 : .infinity)
      VStack(alignment: .leading, spacing: Look.space3) {
        let said = [shown.page.reading, shown.said].filter { !$0.isEmpty }.joined(separator: " ")
        if !said.isEmpty { Text(said).fixedSize(horizontal: false, vertical: true).spoken(said) }
        WaitingFiles(shown: shown, model: model)
        Text(Labels.namesStay).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
          .fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .font(.system(size: Look.textSm))
    .padding(Look.space4)
  }

  private var drop: some View {
    let isOver = model.over.map { $0.student == nil } ?? false
    return VStack(spacing: Look.space2) {
      Image(systemName: "square.and.arrow.down").font(.system(size: 26)).foregroundStyle(Look.link)
        .accessibilityHidden(true)
      Text(Labels.dropTitle).font(.system(size: Look.textMd, weight: .bold)).multilineTextAlignment(.center)
      Text(Labels.dropHint).foregroundStyle(Look.text2).multilineTextAlignment(.center)
      Wrapping(across: Look.space2, down: Look.space2) {
        choose(Labels.chooseFiles, .files)
        choose(Labels.chooseFolder, .folder)
        choose(Labels.splitScan, .scan)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space4)
    .frame(maxWidth: .infinity)
    .background {
      RoundedRectangle(cornerRadius: Look.radiusLg).fill(isOver ? Look.activeLight : Look.surface)
        .strokeBorder(isOver ? Look.active : Look.border, style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
    }
    .fileImporter(
      isPresented: $isOpen,
      allowedContentTypes: choosing == .folder ? [.folder] : choosing == .scan ? [.pdf] : WorkDrop.chosen,
      allowsMultipleSelection: choosing != .scan
    ) {
      guard case .success(let files) = $0 else { return }
      if choosing == .scan { files.first.map(model.split) } else { model.give(files, to: nil) }
    }
  }

  private func choose(_ name: String, _ what: Choosing) -> some View {
    Button(name) { (choosing, isOpen) = (what, true) }
  }
}

/// The files no student could be found for with certainty, and those that can't be used.
private struct WaitingFiles: View {
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  /// Whose student is being typed.
  @State private var finding: String?
  /// One press places one file, though the next one's button may be under the second click of two.
  @State private var pressedAt = Date.distantPast
  @FocusState private var at: String?

  var body: some View {
    let page = shown.page
    let isNone = page.waiting.isEmpty
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(spacing: Look.space2) {
        Text(Labels.waiting).font(.system(size: Look.textMd, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(page.waitingCount).foregroundStyle(Look.text2).spoken(page.waitingCount)
      }
      Text(shown.layout == .grid && isNone ? Labels.nothingWaiting : page.waitingHint).foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
      ForEach(page.waiting) { item($0) }
    }
  }

  private func item(_ file: Rules.WaitingFile) -> some View {
    HStack(alignment: .top, spacing: Look.space2) {
      if !file.isRefused { SeeFile(id: file.id, name: file.name, model: model) }
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(file.pages.isEmpty ? "\(Text(file.name).bold())" : "\(Text(file.name).bold()) · \(file.pages)")
          .lineLimit(2).help(file.name)
        if !file.why.isEmpty { Text(file.why).foregroundStyle(file.isRefused ? Look.danger : Look.text2) }
        if !file.note.isEmpty { Text(file.note).foregroundStyle(Look.danger) }
        if finding == file.id {
          FindStudent(model: model) {
            place(file, on: $0)
          } see: {
            model.see(file.id, named: file.name)
          } close: {
            next(after: file, isGone: false)
          }
        } else {
          acts(file)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      if !file.isRefused { TakeOff(id: file.id, name: file.name, model: model) }
    }
    .padding(Look.space2)
    .background { RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface).strokeBorder(Look.border) }
    .onDrag { file.isRefused ? NSItemProvider() : WorkDrop.hold(file.id, from: nil, in: model) }
  }

  @ViewBuilder private func acts(_ file: Rules.WaitingFile) -> some View {
    if !file.ask.isEmpty { Text(file.ask).fontWeight(.semibold) }
    Wrapping(across: Look.space2, down: Look.space1) {
      ForEach(file.offers, id: \.key) { offer in
        Button(offer.words) { place(file, on: offer.studentId) }.focused($at, equals: file.id)
      }
      if file.isRefused {
        Button(Labels.dismiss) {
          next(after: file, isGone: true)
          model.act { [file] in try await $0.fileDid(.takeOff, fileId: file.id, to: "") }
        }
        .focused($at, equals: file.id)
      } else {
        Button(file.offers.isEmpty ? Labels.chooseStudent : Labels.someoneElse) { finding = file.id }
          .focused($at, equals: file.offers.isEmpty ? file.id : "\(file.id)|else")
      }
    }
    .controlSize(.small)
  }

  private func place(_ file: Rules.WaitingFile, on student: Door.StudentId) {
    guard Date.now.timeIntervalSince(pressedAt) > 0.4 else { return }
    pressedAt = .now
    next(after: file, isGone: true)
    model.act { [file] in try await $0.fileDid(.move, fileId: file.id, to: student.rawValue) }
  }

  /// The keyboard goes to the same place in the list.
  private func next(after file: Rules.WaitingFile, isGone: Bool) {
    finding = nil
    let all = shown.page.waiting
    guard isGone, let place = all.firstIndex(where: { $0.id == file.id }) else { return at = file.id }
    let left = all.filter { $0.id != file.id }
    at = left.isEmpty ? nil : left[min(place, left.count - 1)].id
  }
}

/// A box to type a name in, with the class under it. Return never takes the first of several.
private struct FindStudent: View {
  let model: AddWorkModel
  let choose: (Door.StudentId) -> Void
  let see: () -> Void
  let close: () -> Void
  @State private var typed = ""
  @State private var said = ""
  @State private var fits: [Rules.StudentChoice] = []
  /// The one the arrows are on. The keyboard stays in the box.
  @State private var lit: Int?
  @FocusState private var isIn: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      TextField(Labels.find, text: $typed, prompt: Text(Labels.typeName))
        .labelsHidden().accessibilityLabel(Labels.find)
        .textFieldStyle(.roundedBorder)
        .focused($isIn)
        .onSubmit(press)
        .onKeyPress(.space) {
          guard typed.isEmpty else { return .ignored }
          see()
          return .handled
        }
        .onKeyPress(.downArrow) { step(1) }
        .onKeyPress(.upArrow) { step(-1) }
      if fits.isEmpty { Text(Labels.noStudent).foregroundStyle(Look.text2) }
      ScrollViewReader { scroll in
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(fits.enumerated()), id: \.element.key) { index, one in
              Button {
                choose(one.studentId)
              } label: {
                Text(one.className.isEmpty ? one.name : "\(one.name) · \(one.className)")
                  .frame(maxWidth: .infinity, alignment: .leading).padding(4)
                  .background(lit == index ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusXs))
                  .contentShape(.rect)
              }
              .buttonStyle(.plain)
              .accessibilityAddTraits(lit == index ? .isSelected : [])
              .id(index)
            }
          }
        }
        .onChange(of: lit) { if let lit { scroll.scrollTo(lit) } }
      }
      .frame(maxHeight: 170)
      .fixedSize(horizontal: false, vertical: true)
      if !said.isEmpty { Text(said).foregroundStyle(Look.danger).spoken(said) }
    }
    .onAppear { isIn = true }
    .onExitCommand(perform: close)
    .task(id: typed) {
      (said, lit) = ("", nil)
      let now = try? await model.desk.door.rules.fitsTyped(typed)
      if !Task.isCancelled, let now { fits = now }
    }
  }

  /// ↑ from the first goes back to the box.
  private func step(_ by: Int) -> KeyPress.Result {
    let to = min((lit ?? -1) + by, fits.count - 1)
    lit = to < 0 ? nil : to
    return .handled
  }

  private func press() {
    if let lit, fits.indices.contains(lit) { return choose(fits[lit].studentId) }
    Task {
      guard let press = try? await model.desk.door.rules.fitReturned(typed) else { return }
      said = press.said
      if let student = press.studentId { choose(student) }
    }
  }
}
