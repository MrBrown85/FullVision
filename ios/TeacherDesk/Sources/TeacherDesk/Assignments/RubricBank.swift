import SwiftUI
import TeacherKit

private typealias Labels = Rules.RubricBankLabels

/// The Rubric Bank while it is open: what is listed, the rubric chosen, and what was asked of it
/// (features/rubric-bank/mac/bank.ts).
@MainActor @Observable
final class RubricBankModel {
  struct Chosen: Equatable {
    let from: Door.ClassId
    let id: Door.RubricId
  }

  let page: AssignmentsModel
  let talking: Talking
  var search = ""
  private(set) var isAll = false
  private(set) var open: [Door.ClassId]
  private(set) var hasLoaded = false
  private(set) var shown: Rules.BankShown?
  private(set) var chosen: Chosen?
  private(set) var rubric: Rules.BankRubric?
  /// One assessment to count in Class So Far. Nil for all.
  var only: Door.AssessmentId?
  private(set) var starts: [Rules.RubricStart] = []
  /// Whether it was chosen here, or is the last looked at in this class.
  @ObservationIgnored private var isPicked = false

  init(_ page: AssignmentsModel) {
    (self.page, open) = (page, [page.classId])
    talking = Talking(page.desk)
    talking.tell = { page.tell($0) }
  }

  var classId: Door.ClassId { page.classId }
  var desk: Desk { page.desk }
  private var rules: Rules { page.rules }

  struct Asked: Equatable {
    let version: Int
    let search: String
    let isAll: Bool
    let open: [Door.ClassId]
    let hasLoaded: Bool
    let chosen: Chosen?
    let only: Door.AssessmentId?
  }
  var readFor: Asked {
    Asked(
      version: desk.version, search: search, isAll: isAll, open: open, hasLoaded: hasLoaded, chosen: chosen, only: only)
  }

  func read() async {
    let asked = Rules.BankAsked(isAll: isAll, search: search, open: open)
    let now = try? await rules.readBankShown(classId, asked: asked, hasLoaded: hasLoaded)
    if let now, shown != now { shown = now }
    if starts.isEmpty { starts = (try? await rules.readBankStarts(classId)) ?? [] }
    await settle()
    guard let chosen else { return rubric = nil }
    let read = (try? await rules.readBankRubric(classId, from: chosen.from, rubricId: chosen.id, only: only)) ?? nil
    if !Task.isCancelled, rubric != read { rubric = read }
  }

  /// The one chosen here while it is there, else the last looked at in this class, else the first.
  private func settle() async {
    let rows = shown?.bank.rows ?? []
    if let chosen, isPicked || rows.contains(where: { $0.id == chosen.id && $0.classId == chosen.from }) { return }
    let last = try? await desk.door.readLastRubric(classId)
    let own = rows.filter { $0.classId == classId }
    if let row = own.first(where: { $0.id.rawValue == last }) ?? own.first {
      chosen = Chosen(from: row.classId, id: row.id)
    } else if search.isEmpty {
      chosen = nil
    }
  }

  func choose(_ from: Door.ClassId, _ id: Door.RubricId) {
    (chosen, only, isPicked) = (Chosen(from: from, id: id), nil, true)
    if from == classId { Task { try? await desk.door.keepLastRubric(classId, id: id) } }
  }

  /// Every class's, or this class's own.
  func showAll(_ isAll: Bool) {
    (self.isAll, open) = (isAll, [classId])
    if !isAll, chosen?.from != classId { (chosen, isPicked) = (nil, false) }
    guard isAll, !hasLoaded else { return }
    Task {
      for other in (try? await desk.door.readOtherClasses(classId)) ?? [] { try? await desk.door.lookInClass(other.id) }
      hasLoaded = true
    }
  }

  func fold(_ id: Door.ClassId) {
    if open.contains(id) { open.removeAll { $0 == id } } else { open.append(id) }
  }

  /// ↑ and ↓ through the list.
  func step(_ by: Int) {
    let rows = shown?.bank.rows ?? []
    let now = rows.firstIndex { $0.id == chosen?.id && $0.classId == chosen?.from }
    let next = now.map { $0 + by } ?? 0
    if rows.indices.contains(next) { choose(rows[next].classId, rows[next].id) }
  }

  /// Back to This Class, on this rubric.
  private func goHere(_ id: Door.RubricId) {
    showAll(false)
    choose(classId, id)
  }

  // MARK: Doing

  func duplicate() {
    guard let chosen else { return }
    Task {
      if let copy = (try? await desk.door.duplicateRubric(classId, rubricId: chosen.id)) ?? nil { goHere(copy) }
    }
  }

  /// The first rubric in the list is then chosen.
  func delete(_ id: Door.RubricId) {
    Task {
      try? await desk.door.deleteRubric(classId, rubricId: id)
      if chosen?.id == id { (chosen, isPicked) = (nil, false) }
    }
  }

  func copyHere() {
    guard let chosen else { return }
    Task {
      let made = try? await desk.door.copyRubricTo(chosen.from, rubricId: chosen.id, to: [classId])
      if let copy = made?[classId] { goHere(copy) }
    }
  }

  func copy(to classes: [Door.ClassId]) {
    guard let chosen else { return }
    Task {
      guard let words = try? await rules.bankCopied(classId, rubricId: chosen.id, to: classes) else { return }
      page.tell(Rules.WorkTold.of(words: words, lasts: 6000, change: nil, isReturn: false))
    }
  }

  /// False when the name is empty, or another rubric's. A new one is offered to the classes with a copy.
  func rename(_ name: String) async -> Bool {
    guard let chosen, (try? await rules.bankRenamed(classId, rubricId: chosen.id, name: name)) == true else {
      return false
    }
    Task { await talking.follow { try await $0.bankOffered() } }
    return true
  }
}

/// The class's rubrics to look through, and the editor for one of them (web/Bank.tsx).
struct RubricBank: View {
  @State private var model: RubricBankModel
  @Environment(\.dismiss) private var dismiss
  @FocusState private var isSearching: Bool
  @State private var isEditing = false
  @State private var printing: PrintWork?
  /// Asks while a rubric's window is up, which is over the Bank.
  @State private var windowTalking: Talking

  init(model page: AssignmentsModel) {
    _model = State(initialValue: RubricBankModel(page))
    let talking = Talking(page.desk)
    talking.tell = { page.tell($0) }
    _windowTalking = State(initialValue: talking)
  }

  var body: some View {
    VStack(spacing: 0) {
      head.padding(Look.space4)
      Divider()
      HStack(spacing: 0) {
        side.frame(width: 280)
        Divider()
        BankPane(model: model, edit: edit, makeNew: makeNew, close: { dismiss() }, print: { printing = $0 })
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      }
    }
    .frame(width: 1120, height: 700)
    .background(Look.surface)
    .task(id: model.readFor) { await model.read() }
    .onAppear { isSearching = true }
    .talks(model.talking)
    .sheet(isPresented: $isEditing) {
      RubricWindowSheet {
        await windowTalking.follow { try await $0.bankSaved() } == "saved"
      }
      .talks(windowTalking)
    }
    .sheet(item: $printing) { work in PrintRubricsBox(work: work) { model.page.tell($0) } }
  }

  private var head: some View {
    HStack(spacing: Look.space3) {
      Text(Labels.bank).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      Spacer(minLength: 0)
      if model.shown?.hasOthers == true {
        Picker(
          Labels.whichRubrics,
          selection: Binding {
            model.isAll
          } set: {
            model.showAll($0)
          }
        ) {
          Text(Labels.thisClass).tag(false)
          Text(Labels.allClasses).tag(true)
        }
        .pickerStyle(.segmented).labelsHidden().fixedSize()
      }
      Menu(Labels.newRubric) {
        ForEach(model.starts, id: \.name) { start in
          Button {
            makeNew(start)
          } label: {
            Text(start.name)
            Text(start.about)
          }
        }
      }
      .fixedSize()
      Button(Labels.close) { dismiss() }.keyboardShortcut(.cancelAction)
    }
  }

  private var side: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      TextField(Labels.searchLabel, text: $model.search, prompt: Text(Labels.search))
        .labelsHidden()
        .textFieldStyle(.roundedBorder)
        .focused($isSearching)
        .onKeyPress(.downArrow) { move(1) }
        .onKeyPress(.upArrow) { move(-1) }
        .onSubmit { if model.chosen?.from == model.classId { edit() } }
      ScrollView { RubricBankList(model: model) }
      Text(Labels.keys).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
    }
    .padding(Look.space3)
  }

  private func move(_ by: Int) -> KeyPress.Result {
    model.step(by)
    return .handled
  }

  private func edit() {
    guard let id = model.chosen?.id else { return }
    Task {
      let opened = try? await model.desk.door.rules.rubricWindowOpened(model.classId, id: id)
      isEditing = opened != nil
    }
  }

  private func makeNew(_ start: Rules.RubricStart) {
    Task {
      let opened = try? await model.desk.door.rules.newRubricOpened(
        model.classId, style: start.style, guide: start.guide)
      isEditing = opened != nil
    }
  }
}

/// The rubrics in their groups, or a class's own, which opens and closes.
private struct RubricBankList: View {
  let model: RubricBankModel

  var body: some View {
    let bank = model.shown?.bank
    VStack(alignment: .leading, spacing: 2) {
      ForEach(bank?.groups ?? [], id: \.key) { group in
        if let id = group.classId {
          HStack(spacing: Look.space1) {
            Chevron(isOpen: group.isOpen)
            Text(group.name).bold()
            Spacer(minLength: 0)
          }
          .contentShape(.rect)
          .padding(.top, Look.space2)
          .overlay { FoldButton(name: group.name, isOpen: group.isOpen) { model.fold(id) } }
        } else {
          Text(group.name).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
            .padding(.top, Look.space2)
        }
        if group.isOpen { ForEach(group.rows, id: \.id, content: row) }
        if group.isOpen, group.rows.isEmpty { Text(group.none).foregroundStyle(Look.text2) }
      }
      if let none = bank?.none, !none.isEmpty { Text(none).foregroundStyle(Look.text2) }
    }
    .font(.system(size: Look.textSm))
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func row(_ row: Rules.BankRow) -> some View {
    let isChosen = row.id == model.chosen?.id && row.classId == model.chosen?.from
    return Button {
      model.choose(row.classId, row.id)
    } label: {
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: Look.space1) {
          Text(row.name).bold().lineLimit(1)
          if !row.style.isEmpty { Chip(words: row.style) }
        }
        Text(row.about).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(6)
      .background(isChosen ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isChosen ? .isSelected : [])
  }
}
