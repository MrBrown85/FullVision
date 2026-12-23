import SwiftUI
import TeacherKit

/// The Gradebook: every student down the side and every assessment across the top, as Scores or as Competencies. It is
/// the web page's own rows, columns and words (features/gradebook/model), on Apple's controls and a grid drawn in AppKit.
struct GradebookPage: View {
  @Environment(Desk.self) private var desk
  @Environment(\.savePanel) private var savePanel
  @Environment(\.accessibilityReduceMotion) private var isStill
  @State private var model = GradebookModel()
  @FocusState private var isSearching: Bool

  private typealias Labels = Rules.GradebookLabels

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
        UndoMessage(words: told.words, undo: hasUndo ? { model.takeBack(desk) } : nil).id(told)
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
      AddObservation(note: note).onDisappear { model.observed(note, desk) }
    }
    .task(id: Asked(version: desk.version, choices: model.choices)) { await model.read(desk) }
    .task(id: Room(width: model.room, isShort: model.isShort)) { await model.fit(desk) }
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
      ResultsPanel(results: model.results) {
        model.markUnmarked($0, desk)
      } observe: {
        model.observeListed($0, desk)
      }
      .modifier(FadesIn(isOpen: model.results.openOn != nil, isStill: isStill))
      .inspectorColumnWidth(min: 380, ideal: 460, max: 720)
    }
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
        FilterButton(model: model)
        if let sheet = model.sheet, !sheet.shows.isEmpty {
          ShowControl(shows: sheet.shows, chosen: sheet.show, model: model)
        }
        if let classId = desk.classId {
          let asks = [URLQueryItem(name: "course", value: classId.rawValue), URLQueryItem(name: "new", value: "1")]
          HStack(spacing: Look.space2) {
            FilterChips(model: model)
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

  /// ⋯, for what is rarely wanted.
  private var more: some View {
    Menu {
      Button(Rules.GradesPrintLabels.printGrades) { model.openPrint(desk) }
      Button(Labels.export) { model.export(desk, in: savePanel) }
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
        GridBox(shown: shown, model: model, desk: desk)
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

/// What was just done, with a button that takes it back. It goes by itself after ten seconds (ui/UndoMessage.tsx).
struct UndoMessage: View {
  let words: String
  /// Nil when there is nothing to take back: a list was copied, or a file is being made.
  let undo: (() -> Void)?

  var body: some View {
    HStack(spacing: 12) {
      Text(words)
      if let undo {
        Button(Shared.undo, action: undo)
          .buttonStyle(.plain)
          .font(.system(size: Look.textBase, weight: .semibold))
          .padding(.horizontal, 12)
          .padding(.vertical, 4)
          .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.onFill.opacity(0.3)) }
          .contentShape(.rect)
      }
    }
    .font(.system(size: Look.textMd))
    .foregroundStyle(Look.onFill)
    .padding(.horizontal, 20)
    .padding(.vertical, 10)
    .background(Look.message, in: .rect(cornerRadius: Look.radius))
    .shadow(color: .black.opacity(0.12), radius: 16, y: 8)
    .padding(.bottom, 24)
    .transition(.offset(y: 12).combined(with: .opacity))
    .accessibilityElement(children: .contain)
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
  @Environment(Desk.self) private var desk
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
      if let classId = desk.classId {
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
