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
  /// A strip over the cards, not a column.
  let isGrid: Bool
  /// The room a column beside the students has.
  let height: CGFloat?
  @State private var choosing: Choosing?
  @State private var isOpen = false

  var body: some View {
    let layout =
      isGrid
      ? AnyLayout(HStackLayout(alignment: .top, spacing: Look.space3))
      : AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space3))
    layout {
      drop.frame(width: isGrid ? 340 : nil)
      VStack(alignment: .leading, spacing: Look.space3) {
        let said = [shown.page.reading, shown.said].filter { !$0.isEmpty }.joined(separator: " ")
        if !said.isEmpty {
          Text(said).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2).fixedSize(
            horizontal: false, vertical: true
          ).spoken(said)
        }
        WaitingFiles(shown: shown, model: model)
        if height != nil { Spacer(minLength: 0) }
        Text(Labels.namesStay).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(Look.space3)
          .background(Look.bg, in: .rect(cornerRadius: 10))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .font(.system(size: Look.textSm))
    .padding(Look.space4)
    .frame(minHeight: height, alignment: .top)
    .background(Look.surface)
  }

  private var drop: some View {
    let isOver = model.over.map { $0.student == nil } ?? false
    return VStack(spacing: 6) {
      Image(systemName: "tray.and.arrow.up").font(.system(size: 16))
        .accessibilityHidden(true)
      Text(Labels.dropTitle).font(.system(size: Look.textMd, weight: .bold)).foregroundStyle(Look.text)
      Text(Labels.dropHint)
      Wrapping(across: Look.space2, down: Look.space2) {
        choose(Labels.chooseFiles, .files)
        choose(Labels.chooseFolder, .folder)
        choose(Labels.splitScan, .scan)
      }
      .padding(.top, Look.space1)
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(isOver ? Look.link : Look.text3)
    .multilineTextAlignment(.center)
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 18)
    .frame(maxWidth: .infinity)
    .background {
      RoundedRectangle(cornerRadius: Look.radius).fill(isOver ? Look.activeLight : Look.bg)
        .strokeBorder(isOver ? Look.active : Look.border2, style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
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
    Button {
      (choosing, isOpen) = (what, true)
    } label: {
      Text(name).foregroundStyle(Look.link)
    }
    .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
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
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        Text(Labels.waiting).font(.system(size: Look.textMd, weight: .bold)).accessibilityAddTraits(.isHeader)
        Spacer(minLength: 0)
        Text(page.waitingCount).font(.system(size: Look.textXs)).foregroundStyle(Look.text3).spoken(page.waitingCount)
      }
      Text(shown.layout == .grid && isNone ? Labels.nothingWaiting : page.waitingHint)
        .font(.system(size: Look.textXs)).foregroundStyle(Look.text3).padding(.top, -4)
        .fixedSize(horizontal: false, vertical: true)
      LazyVGrid(
        columns: [GridItem(.adaptive(minimum: 280), spacing: Look.space2, alignment: .top)], alignment: .leading,
        spacing: Look.space2
      ) { ForEach(page.waiting) { item($0) } }
    }
  }

  private func item(_ file: Rules.WaitingFile) -> some View {
    HStack(alignment: .top, spacing: Look.space3) {
      if !file.isRefused { SeeFile(id: file.id, name: file.name, model: model, isLarge: true) }
      VStack(alignment: .leading, spacing: Look.space1) {
        HStack(alignment: .firstTextBaseline, spacing: Look.space1) {
          Text(file.name).font(.system(size: Look.textBase, weight: .semibold))
          if !file.pages.isEmpty { Text("· \(file.pages)").foregroundStyle(Look.text3).fixedSize() }
        }
        .lineLimit(1).help(file.name)
        .accessibilityElement(children: .combine)
        if !file.why.isEmpty { Text(file.why).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
        if !file.note.isEmpty {
          Text(file.note).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.danger)
        }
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
      .frame(maxWidth: .infinity, alignment: .leading)
      if !file.isRefused { TakeOff(id: file.id, name: file.name, model: model) }
    }
    .padding(10)
    .background {
      RoundedRectangle(cornerRadius: 10).fill(file.isRefused ? Look.bg : Look.surface).strokeBorder(Look.dividerMedium)
    }
    .onDrag { file.isRefused ? NSItemProvider() : WorkDrop.hold(file.id, from: nil, in: model) }
  }

  @ViewBuilder private func acts(_ file: Rules.WaitingFile) -> some View {
    if !file.ask.isEmpty { Text(file.ask).fontWeight(.bold) }
    Wrapping(across: 6, down: 6) {
      ForEach(file.offers, id: \.key) { offer in
        Button(offer.words) { place(file, on: offer.studentId) }
          .buttonStyle(DeskButton(kind: file.ask.isEmpty ? .outline : .main)).focused($at, equals: file.id)
      }
      if file.isRefused {
        Button(Labels.dismiss) {
          next(after: file, isGone: true)
          model.act { [file] in try await $0.fileDid(.takeOff, fileId: file.id, to: "") }
        }
        .focused($at, equals: file.id)
      } else {
        Button {
          finding = file.id
        } label: {
          Text(file.offers.isEmpty ? Labels.chooseStudent : Labels.someoneElse)
          if file.offers.isEmpty { Image(systemName: "chevron.down").imageScale(.small) }
        }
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
  /// They moved it there, not the pointer.
  @State private var isStepping = false
  @FocusState private var isIn: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      TextField(Labels.find, text: $typed, prompt: Text(Labels.typeName))
        .labelsHidden().accessibilityLabel(Labels.find)
        .textFieldStyle(.search)
        .focused($isIn)
        .onSubmit(press)
        .onKeyPress(.space) {
          guard typed.isEmpty else { return .ignored }
          see()
          return .handled
        }
        .onKeyPress(.downArrow) { step(1) }
        .onKeyPress(.upArrow) { step(-1) }
      if fits.isEmpty {
        Text(Labels.noStudent).font(.system(size: Look.textXs)).foregroundStyle(Look.text3).padding(
          .horizontal, Look.space2
        )
        .padding(.vertical, 6)
      }
      ScrollViewReader { scroll in
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(fits.enumerated()), id: \.element.key) { index, one in
              Button {
                choose(one.studentId)
              } label: {
                Text(one.className.isEmpty ? one.name : "\(one.name) · \(one.className)")
                  .padding(.horizontal, Look.space2)
                  .frame(maxWidth: .infinity, minHeight: 30, alignment: .leading)
                  .background(lit == index ? Look.activeLight : .clear, in: .rect(cornerRadius: 5))
                  .contentShape(.rect)
              }
              .buttonStyle(.bare)
              .onHover { if $0 { (isStepping, lit) = (false, index) } }
              .accessibilityAddTraits(lit == index ? .isSelected : [])
              .id(index)
            }
          }
        }
        .onChange(of: lit) { if let lit, isStepping { scroll.scrollTo(lit) } }
      }
      .padding(2)
      .frame(maxHeight: 180)
      .fixedSize(horizontal: false, vertical: true)
      .overlay {
        if !fits.isEmpty { RoundedRectangle(cornerRadius: 7).strokeBorder(Look.dividerMedium).allowsHitTesting(false) }
      }
      if !said.isEmpty { Text(said).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).spoken(said) }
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
    (isStepping, lit) = (true, to < 0 ? nil : to)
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
