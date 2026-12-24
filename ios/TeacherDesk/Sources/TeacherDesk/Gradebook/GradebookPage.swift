import SwiftUI
import TeacherKit

/// The Gradebook: every student down the side and every assessment across the top, as Scores or as Competencies. It is
/// the web page's own rows, columns and words (features/gradebook/model), on Apple's controls and a grid drawn in AppKit.
struct GradebookPage: View {
  let desk: Desk
  @Environment(\.savePanel) private var savePanel
  @Environment(\.accessibilityReduceMotion) private var isStill
  @State private var model: GradebookModel
  @State private var size = CGSize.zero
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
    .animation(.easeOut(duration: Look.durationNormal), value: model.told)
    .alert(
      model.asked?.question.title ?? "",
      isPresented: Binding {
        model.asked != nil
      } set: { isAsking in
        if !isAsking { model.asked = nil }
      },
      presenting: model.asked
    ) { asked in
      Button(asked.question.yes, role: asked.question.isDanger ? .destructive : nil) {
        Task { await asked.yes() }
      }
      Button(Shared.cancel, role: .cancel) {}
    } message: { asked in
      Text(asked.question.message)
    }
    .sheet(item: Bindable(model).printing) { PrintGradesBox(model: $0) }
    .sheet(item: Bindable(model).observing) { note in
      AddObservation(note: note).onDisappear { model.observed(note) }
    }
    .sheet(item: Bindable(model).grading) { grader in
      GraderSheet(grader: grader, room: size).onDisappear { model.graded(grader) }
    }
    .task(id: Asked(version: desk.version, choices: model.choices)) { await model.read() }
    .task(id: Room(width: model.room, isShort: model.isShort)) { await model.fit() }
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      size = $0
    }
    .onGeometryChange(for: Bool.self) {
      $0.size.height + $0.safeAreaInsets.top <= 700
    } action: {
      model.isShort = $0
    }
    // SwiftUI counts the student list's width in this page's least, and again beside it: a small window would not fit.
    .frame(minWidth: 0)
    .inspector(
      isPresented: Binding {
        model.results.openOn != nil
      } set: { isOpen in
        if !isOpen { model.results.close() }
      }
    ) {
      ResultsPanel(results: model.results, page: model)
        .modifier(FadesIn(isOpen: model.results.openOn != nil, isStill: isStill))
        .inspectorColumnWidth(min: 380, ideal: 460, max: 720)
    }
    // For the boxes on the page, and in the sheets over it.
    .modifier(HearsUndo())
    // SwiftUI slides it even under Reduce Motion.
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
        Picker(Labels.viewMode, selection: $model.view) {
          Text(Labels.scores).tag(Rules.View.scores)
          Text(Labels.competencies).tag(Rules.View.competencies)
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .fixedSize()
        TextField(Labels.search, text: $model.search)
          .textFieldStyle(.roundedBorder)
          .frame(width: 200)
          .focused($isSearching)
          .onExitCommand { model.search = "" }
          .accessibilityLabel(Labels.searchStudents)
          .overlay(alignment: .trailing) { if !model.search.isEmpty { clearSearch } }
        FilterButton(model: model).focused($isOnFilter)
        if let sheet = model.sheet, !sheet.shows.isEmpty {
          ShowControl(shows: sheet.shows, chosen: sheet.show, model: model)
        }
        if let classId = desk.classId {
          let asks = [URLQueryItem(name: "course", value: classId.rawValue), URLQueryItem(name: "new", value: "1")]
          HStack(spacing: Look.space2) {
            FilterChips(chips: chips) { isOnFilter = true }
            more
            Link(Labels.newAssessment, destination: Today.at("/assignments", asks))
              .buttonStyle(.borderedProminent)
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
    Menu {
      Button(Rules.GradesPrintLabels.printGrades) { model.openPrint() }
      Button(Labels.export) { model.export(in: savePanel) }
    } label: {
      // As text it is as tall as the button beside it.
      Text(Image(systemName: "ellipsis"))
    }
    .menuIndicator(.hidden)
    .fixedSize()
    .help(Labels.more)
    .accessibilityLabel(Labels.more)
  }

  /// The × in the search box. The keyboard stays in the box.
  private var clearSearch: some View {
    Button {
      model.search = ""
      isSearching = true
    } label: {
      Image(systemName: "xmark.circle.fill").foregroundStyle(Look.text3).padding(.horizontal, 6)
    }
    .buttonStyle(.plain)
    .help(Labels.clearSearch)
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
      model.room = $0
    }
  }
}

/// Under Reduce Motion, what opens fades in where it is.
private struct FadesIn: ViewModifier {
  let isOpen: Bool
  let isStill: Bool
  @State private var isIn = false

  func body(content: Content) -> some View {
    content
      .opacity(isIn || !isStill ? 1 : 0)
      .onChange(of: isOpen, initial: true) {
        withAnimation(.easeOut(duration: Look.durationNormal)) { isIn = isOpen }
      }
  }
}

/// All, and each kind of work with something waiting. A press on the one that is on goes back to All.
private struct ShowControl: View {
  let shows: [Rules.SheetShow]
  let chosen: Rules.Show
  let model: GradebookModel
  @FocusState private var focused: Rules.Show?

  var body: some View {
    HStack(spacing: Look.space1) {
      ForEach(shows) { choice in
        Toggle(
          isOn: Binding {
            choice.id == chosen
          } set: { _ in
            model.show(choice.next)
          }
        ) {
          HStack(spacing: 6) {
            Text(choice.name)
            if let count = choice.count { badge(Int(count), isAmber: choice.id == .toReturn) }
          }
        }
        .toggleStyle(.button)
        .help(choice.tip)
        .focused($focused, equals: choice.id)
        .onHover { model.rest(on: $0 ? choice.id : nil) }
      }
    }
    .onChange(of: focused) { model.rest(on: focused) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Rules.GradebookLabels.show)
  }

  private func badge(_ count: Int, isAmber: Bool) -> some View {
    Text("\(count)")
      .font(.system(size: Look.textXs, weight: .bold))
      .monospacedDigit()
      .foregroundStyle(isAmber ? Look.demoPillText : Look.onFill)
      .padding(.horizontal, 5)
      .frame(minWidth: 18, minHeight: 18)
      .background(isAmber ? Look.demoPillBg : Look.activeFill, in: .capsule)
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
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .shadow(color: .black.opacity(0.08), radius: 2, y: 1)
    .padding(Look.space3)
  }

  @ViewBuilder private var wayOut: some View {
    switch empty.wayOut {
    case .addStudents:
      if let classId = model.desk.classId {
        let asks = [
          URLQueryItem(name: "course", value: classId.rawValue), URLQueryItem(name: "manage", value: "students"),
        ]
        Link(Labels.addStudents, destination: Today.at("/dashboard", asks)).buttonStyle(.bordered)
      }
    case .clearSearch:
      Button(Labels.clearSearch) { model.search = "" }
    case .clearFilters:
      Button(Labels.clearFilters) { model.clearFilters() }
    case .showAllStudents:
      Button(Labels.showAllStudents) { model.narrow(to: []) }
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
