import SwiftUI
import TeacherKit

/// The Gradebook: every student down the side and every assessment across the top, as Scores or as Competencies. It is
/// the web page's own rows, columns and words (features/gradebook/model), on Apple's controls and a grid drawn in AppKit.
struct GradebookPage: View {
  let desk: Desk
  @Environment(\.savePanel) private var savePanel
  @Environment(\.accessibilityReduceMotion) private var isStill
  @State private var model: GradebookModel
  @FocusState private var isSearching: Bool
  @FocusState private var isOnFilter: Bool

  private typealias Labels = Rules.GradebookLabels

  init(desk: Desk) {
    self.desk = desk
    _model = State(initialValue: GradebookModel(desk))
  }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      bar
      if let empty = model.empty {
        EmptyGradebook(empty: empty, model: model)
        Spacer(minLength: 0)
      } else {
        grid
        if let sheet = model.sheet { GradebookKey(entries: sheet.key) }
      }
    }
    .background(Look.bg)
    .overlay(alignment: .bottom) {
      if let told = model.told {
        let hasUndo = told.undoes != nil || model.undoTold != nil
        UndoMessage(words: told.words, undo: hasUndo ? { model.takeBack() } : nil).id(told)
      }
    }
    .modifier(AsksFirst(asked: Bindable(model).asked))
    .box(item: Bindable(model).printing) { PrintGradesBox(model: $0) }
    .box(item: Bindable(model).observing) { note in
      AddObservation(note: note).onDisappear { model.observed(note) }
    }
    .grades(Bindable(model).grading, starts: model.starts) { model.graded($0) }
    .task(id: Asked(version: desk.version, choices: model.choices)) { await model.read() }
    .task(id: Room(width: model.room, isShort: model.isShort)) { await model.fit() }
    .onGeometryChange(for: Bool.self) {
      $0.size.height + $0.safeAreaInsets.top <= 700
    } action: {
      model.isShort = $0
    }
    // SwiftUI counts the student list's width in this page's least, and again beside it: a small window would not fit.
    .frame(minWidth: 0)
    .resultsBeside(model.results, model)
    // For the boxes on the page, and in the sheets over it.
    .modifier(HearsUndo())
    // Nothing slides under Reduce Motion.
    .transaction { if isStill { $0.disablesAnimations = true } }
    .focusedSceneValue(\.findStudents) { isSearching = true }
  }

  /// What a read answers: the data as it now is, looked at this way.
  private struct Asked: Equatable {
    let version: Int
    let choices: Rules.Choices?
  }

  private struct Room: Equatable {
    let width: CGFloat
    let isShort: Bool
  }

  private var bar: some View {
    @Bindable var model = model
    return Wrapping(across: Look.space2, down: Look.space2, fillsLast: true) {
      Group {
        if let classId = desk.classId { ClassMenu(classId: classId).fixedSize() }
        Segments(Labels.viewMode, selection: $model.view) {
          Text(Labels.scores).tag(Rules.View.scores)
          Text(Labels.competencies).tag(Rules.View.competencies)
        }
        .labelsHidden()
        .fixedSize()
        TextField(Labels.search, text: $model.search)
          .textFieldStyle(.search(button: Look.controlH))
          .frame(width: FilterButton.search)
          .focused($isSearching)
          .onExitCommand { model.search = "" }
          .accessibilityLabel(Labels.searchStudents)
          .overlay(alignment: .trailing) {
            HStack(spacing: 0) {
              if !model.search.isEmpty { clearSearch }
              FilterButton(model: model).focused($isOnFilter)
            }
          }
        if let sheet = model.sheet, !sheet.shows.isEmpty {
          ShowControl(shows: sheet.shows, chosen: sheet.show, model: model)
        }
        if desk.classId != nil {
          HStack(spacing: Look.space2) {
            FilterChips(chips: chips, toFilter: toFilter)
            more
            Button(Labels.newAssessment) { desk.makeAssessment() }
              .buttonStyle(.main)
              .fixedSize()
          }
        }
      }
      // As tall as the tallest, each in the middle of its line.
      .frame(minHeight: 26)
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 0.5) }
  }

  /// A button takes the keyboard only with the Mac's Keyboard Navigation on. Sent there without it, the keyboard goes to
  /// the search box, and so does what is typed next.
  private func toFilter() { if NSApp.isFullKeyboardAccessEnabled { isOnFilter = true } }

  private var chips: [FilterChips.Chip] {
    model.chips.map { chip in
      let isStudents = chip.key == "students"
      let does = isStudents ? Labels.showAllStudents : Labels.removeFilter
      return FilterChips.Chip(
        key: chip.key, text: chip.text, tip: does, spoken: isStudents ? does : "\(does): \(chip.text)"
      ) { model.remove(chip) }
    }
  }

  /// ⋯, for what is rarely wanted.
  private var more: some View {
    HouseMenu {
      Button(Rules.GradesPrintLabels.printGrades) { model.openPrint() }
      Button(Labels.export) { model.export(in: savePanel) }
    } label: {
      // As text it is as tall as the button beside it.
      Text(Image(systemName: "ellipsis"))
    }
    .menuKind(.more)
    .menuIndicator(.hidden)
    .fixedSize()
    .help(Labels.more)
    .accessibilityLabel(Labels.more)
  }

  /// The keyboard stays in the box.
  private var clearSearch: some View {
    ClearSearch {
      model.search = ""
      isSearching = true
    }
    .accessibilityLabel(Labels.clearSearch)
  }

  private var grid: some View {
    ZStack {
      if let shown = model.shown {
        GridBox(shown: shown, model: model)
      } else {
        Look.surface
      }
    }
    .clipShape(.rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      model.has(room: $0)
    }
  }
}

/// All, and each kind of work with something waiting. A press on the one that is on goes back to All.
private struct ShowControl: View {
  let shows: [Rules.SheetShow]
  let chosen: Rules.Show
  let model: GradebookModel

  var body: some View {
    Segments(Rules.GradebookLabels.show, selection: picked) {
      ForEach(shows) { choice in
        HStack(spacing: 6) {
          Text(choice.name)
          if let count = choice.count {
            // To Grade holds two digits' room: a filter can take it from 30 to 4.
            SegmentCount(
              count: Int(count), tone: choice.id == .toReturn ? .amber : .blue, holdsTwo: choice.id == .toGrade)
          }
        }
        .contentShape(.rect.inset(by: -Look.space3))
        .onHover { model.rest(on: $0 && choice.id != chosen ? choice.id : nil) }
        .help(choice.tip)
        .tag(choice.id)
      }
    }
    .labelsHidden()
    .fixedSize()
  }

  private var picked: Binding<Rules.Show> {
    Binding {
      chosen
    } set: { id in
      model.rest(on: nil)
      if let choice = shows.first(where: { $0.id == id }) { model.show(choice.next) }
    }
  }
}

/// In place of the grid when there is nothing to put in it: why, and the one step that changes it.
private struct EmptyGradebook: View {
  let empty: Rules.EmptyPage
  let model: GradebookModel

  private typealias Labels = Rules.GradebookLabels

  var body: some View {
    VStack(spacing: Look.space3) {
      Text(empty.text).font(.system(size: 15, weight: .semibold)).multilineTextAlignment(.center)
      wayOut
    }
    .padding(Look.space6)
    .frame(maxWidth: 440)
    .onSurface(Look.radius, Look.shadowSm)
    .padding(Look.space3)
  }

  @ViewBuilder private var wayOut: some View {
    switch empty.wayOut {
    case .addStudents:
      if let classId = model.desk.classId {
        Button(Labels.addStudents) { model.desk.place = .classSettings(classId, tab: "students") }
      }
    case .clearSearch:
      Button(Labels.clearSearch) { model.search = "" }
    case .clearFilters:
      Button(Labels.clearFilters) { model.clearFilters() }
    case .showAllStudents:
      Button(Labels.showAllStudents) { model.narrow(to: []) }
    case .tryAgain:
      Button(Rules.SharedLabels.tryAgain) { Task { await model.tryAgain() } }
    case nil:
      EmptyView()
    }
  }
}

/// Puts the keyboard in the page's search box: Find, ⌘F.
struct FindStudents: FocusedValueKey {
  typealias Value = @MainActor () -> Void
}

extension FocusedValues {
  var findStudents: FindStudents.Value? {
    get { self[FindStudents.self] }
    set { self[FindStudents.self] = newValue }
  }
}
