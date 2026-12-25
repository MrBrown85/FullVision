import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// The class's assessments: the cards to grade in, in their module folders, the calendar, and Bulk Edit
/// (features/assignments/web/Assignments.tsx).
struct AssignmentsPage: View {
  @State private var model: AssignmentsModel
  @Environment(Desk.self) private var desk
  @Environment(\.accessibilityReduceMotion) private var isStill
  @Environment(\.printPanel) private var printPanel
  @State private var size = CGSize.zero
  @State private var window: NSWindow?

  init(desk: Desk, classId: Door.ClassId) { self.init(model: AssignmentsModel(desk, classId)) }
  init(model: AssignmentsModel) { _model = State(initialValue: model) }

  private var view: Door.AssignView { model.tools?.view ?? .assess }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      WorkToolbar(model: model, isNarrow: size.width < 1100)
      if view == .assess, let student = model.tools?.student, !student.isEmpty {
        (Text("\(Labels.grading) ") + Text(student).bold())
          .frame(maxWidth: .infinity)
          .padding(.vertical, 6)
          .background(Look.activeLight)
      }
      switch view {
      case .assess: WorkCards(model: model).background(StepKeys(model: model))
      case .calendar: WorkCalendar(model: model)
      case .bulk: BulkEdit(model: model)
      }
    }
    .modifier(ReadsWork(model: model))
    .task(id: Looked(version: desk.version, isAway: desk.isOffline || desk.isLocked)) { await model.look() }
    .task(id: desk.isOffline || desk.isLocked) { await model.lookForAsking() }
    .foregroundStyle(Look.text)
    .background(Look.bg)
    .overlay(alignment: .bottom) {
      if let told = model.told {
        UndoMessage(words: told.words, undo: told.change == nil ? nil : { model.takeBack() }).id(told)
      }
    }
    .modifier(DeckOver(model: model))
    .spoken(model.told?.words)
    .modifier(AsksFirst(asked: Bindable(model).asked))
    .talks(model.talking)
    .box(item: Bindable(model).previewing) { StudentPreviewSheet(preview: $0, room: size) }
    .box(item: Bindable(model).over) { over in WorkOver(over: over, model: model) }
    // Over the Work Wall when that is open, and over the page when it isn't.
    .modifier(GraderOver(model: model, isHere: model.wall?.shown == nil))
    .modifier(WallOver(model: model, room: size))
    .box(item: Bindable(model).observing) { note in
      AddObservation(note: note).onDisappear { model.observed(note) }
    }
    .environment(\.isNarrowPage, size.width < 900)
    .background(WindowFound { window = $0 })
    .onChange(of: model.sheet) {
      guard let id = model.sheet else { return }
      model.sheet = nil
      Task { await model.printSheet(id, in: printPanel, over: window) }
    }
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      size = $0
    }
    .frame(minWidth: 0)
    .resultsBeside(model.results, model)
    .modifier(HearsUndo())
    .modifier(TakesUndo(last: model.told?.change ?? model.lastDeleted, undo: model.hasUndo ? { model.undo() } : nil))
    .transaction { if isStill { $0.disablesAnimations = true } }
    .focusedSceneValue(model)
    .onChange(of: view, initial: true) { desk.isListAway = view != .assess }
    .onAppear { desk.finish = { [weak model] in await model?.finish() } }
    .onDisappear {
      model.deck.close()
      desk.isListAway = false
      if desk.place != .page(.assignments) { CalendarModel.forgetMonth() }
      Task { await model.finish() }
    }
  }

  private struct Looked: Equatable {
    let version: Int
    let isAway: Bool
  }
}

/// Apart from the page, which has nothing else to do at a press.
private struct ReadsWork: ViewModifier {
  let model: AssignmentsModel

  func body(content: Content) -> some View { content.reads(model.readFor) { try await model.read() } }
}

/// Assess: every folder and card down the page.
private struct WorkCards: View {
  let model: AssignmentsModel
  /// The folder or card whose heading has the keyboard.
  @FocusState private var at: String?
  /// Where the page was before one of Show's choices.
  @State private var place = ScrollPosition(edge: .top)
  @State private var top: CGFloat = 0
  @State private var wasTop: CGFloat = 0
  /// How many headings are drawn, from the top. The first screenful comes at once and the rest below it, a few at a time, so
  /// a class with sixty pieces opens without holding the app still.
  @State private var drawn = screenful

  private static let screenful = 20

  var body: some View {
    ScrollViewReader { scroll in
      ScrollView {
        // Not lazy: VoiceOver's list of headings has only the ones that are made, and a card made as it is scrolled to moves
        // the ones under it.
        VStack(spacing: Look.space3) {
          if let list = model.shown { work(list) }
          if model.isComing { ProgressView() }
        }
        .padding([.horizontal, .top], Look.space3)
        .padding(.bottom, Look.space8)
        .frame(maxWidth: .infinity)
      }
      .scrollPosition($place)
      .onScrollGeometryChange(for: CGFloat.self) {
        $0.contentOffset.y
      } action: {
        top = $1
      }
      .onChange(of: at) { if let at { scroll.scrollTo(at) } }
      .onChange(of: model.nextHead) {
        guard let next = model.nextHead else { return }
        (drawn, at, model.nextHead) = (.max, next, nil)
      }
      .onChange(of: model.tools?.asked.show) { was, now in
        // A choice of Show's starts at the top. All puts back the place it was left at.
        guard let was, let now else { return }
        if was == .all { wasTop = top }
        place.scrollTo(y: now == .all ? wasTop : 0)
      }
      .task(id: heads.isEmpty) {
        while !Task.isCancelled, drawn < heads.count {
          try? await Task.sleep(for: .milliseconds(8))
          drawn = min(drawn, heads.count) + 6
        }
        if !Task.isCancelled, !heads.isEmpty { drawn = .max }
      }
      .task(id: model.cards.isEmpty) {
        guard let linked = model.linked, let card = model.cards.first(where: { $0.id == linked }) else { return }
        scroll.scrollTo(card.key, anchor: .top)
      }
    }
  }

  /// Every heading in the order they are down the page.
  private var heads: [String] {
    guard let list = model.shown else { return [] }
    return list.folders.flatMap { [$0.key] + ($0.isOpen ? $0.cards.map(\.key) : []) }
      + list.loose.map(\.key)
  }

  /// The ones drawn so far, and always as far as the card a link led to.
  private func drawn(of heads: [String]) -> Set<String> {
    let card = model.linked.flatMap { id in model.cards.first { $0.id == id } }
    let linked = card.flatMap { heads.firstIndex(of: $0.key) } ?? 0
    return Set(heads.prefix(max(drawn, linked + Self.screenful)))
  }

  private func head(_ key: String, _ name: String, _ press: @escaping () -> Void) -> FoldHead {
    FoldHead(key: key, name: name, at: $at, hasKeyboard: at == key, go: go) {
      at = key
      press()
    }
  }

  /// To the heading before or after, as the page is now.
  private func go(_ way: Int, from key: String) -> KeyPress.Result {
    let heads = heads
    guard let now = heads.firstIndex(of: key), heads.indices.contains(now + way) else { return .ignored }
    at = heads[now + way]
    return .handled
  }

  @ViewBuilder private func work(_ list: Rules.WorkList) -> some View {
    if let empty = list.empty {
      NothingToShow(title: empty.title, hint: empty.hint, tryAgain: empty.canTryAgain ? { model.tryAgain() } : nil)
    }
    if list.hasNone { MakeFirst(model: model, mayMakeQuiz: list.mayMakeQuiz) }
    if list.hasNoMatch { NoMatch(model: model) }
    let heads = heads
    let drawn = drawn(of: heads)
    ForEach(Array(list.folders.enumerated()), id: \.element.key) { index, folder in
      if drawn.contains(folder.key) {
        FolderPart(
          folder: folder, model: model, place: index, count: list.folders.count - 1,
          head: head(folder.key, folder.name) { model.press(folder) }
        ) { if self.drawn == .max || drawn.contains($0.key) { card($0, .h3, isLoose: folder.isUngrouped) } }
      }
    }
    ForEach(list.loose, id: \.key) {
      if drawn.contains($0.key) { card($0, .h2, isLoose: true) }
    }
    // Away while anything hides work: a module made then would hold no card on the page.
    if heads.last.map(drawn.contains) != false, !list.isNarrowed, list.mayMake, !list.hasNone, list.empty == nil {
      Button(Labels.addModule) { model.addModule() }.buttonStyle(AddDashed())
    }
  }

  private func card(_ card: Rules.WorkCard, _ level: AccessibilityHeadingLevel, isLoose: Bool) -> some View {
    WorkCardPart(
      card: card, level: level, model: model, isLoose: isLoose,
      head: head(card.key, card.title) { model.press(card) },
      place: CardStand(card, in: model)
    )
    .equatable()
    .opacity(isFaded(card) ? 0.35 : 1)
    .animation(Look.easeOut(Look.motionFast), value: model.preview)
  }

  private func isFaded(_ card: Rules.WorkCard) -> Bool { model.preview.map { !card.fits.contains($0) } ?? false }
}

/// What to do in a class with none.
private struct MakeFirst: View {
  let model: AssignmentsModel
  let mayMakeQuiz: Bool

  var body: some View {
    HStack(spacing: Look.space2) {
      if mayMakeQuiz { Button("+ \(Labels.quiz)") { model.desk.makeQuiz() }.buttonStyle(.outline) }
      Button("+ \(Labels.makeAssessment)") { model.desk.makeAssessment() }.buttonStyle(.main)
    }
    .padding(.bottom, Look.space8)
  }
}

/// The search or the filters leave none.
private struct NoMatch: View {
  let model: AssignmentsModel

  var body: some View {
    VStack(spacing: Look.space1) {
      Text(Labels.noMatch).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      HStack(spacing: Look.space1) {
        Text(Labels.noMatchHint).foregroundStyle(Look.text2)
        Button(Labels.clearAll) { model.change { try await $0.clearAll($1) } }
          .buttonStyle(.bare).foregroundStyle(Look.link)
      }
    }
    .padding(.vertical, Look.space12)
  }
}

/// What opens over the page.
private struct WorkOver: View {
  let over: AssignmentsModel.Over
  let model: AssignmentsModel

  var body: some View {
    switch over {
    case .deleted: DeletedWork(classId: model.classId)
    case .bringIn: BringIn(classId: model.classId) { model.bring($0) }
    case .rubrics: RubricBank(model: model)
    case .asking(let id):
      GroupsAsking(classId: model.classId, assessmentId: id) { model.over = .change(id, asked: $0) }
    case .change(let id, let asked):
      // Back to the list it was opened from, for any still asking.
      ChangeGroups(classId: model.classId, assessmentId: id, asked: asked) {
        model.over = asked == nil ? nil : .asking(id)
      }
    case .print(let work): PrintRubricsBox(work: work) { model.tell($0) }
    case .editRubric(let talking): RubricFromGrader(talking: talking)
    }
  }
}

/// The heading of a folder or a card. A press anywhere on it folds what is under it, as Return and Space do, and ↑ and ↓
/// go to the headings before and after.
struct FoldHead: ViewModifier {
  let key: String
  let name: String
  let at: FocusState<String?>.Binding
  let hasKeyboard: Bool
  let go: (_ way: Int, _ from: String) -> KeyPress.Result
  let press: () -> Void
  /// It was clicked: the keyboard is on it, and its ring waits for the next key, as on the web.
  @State private var isByMouse = false

  func body(content: Content) -> some View {
    content
      .contentShape(.rect)
      .onTapGesture {
        isByMouse = true
        press()
      }
      .contentShape(.focusEffect, .rect(cornerRadius: Look.radiusSm))
      .focusable()
      .focused(at, equals: key)
      .onKeyPress(phases: .down) { _ in
        isByMouse = false
        return .ignored
      }
      .onKeyPress(keys: [.return, .space], phases: .down) { _ in
        press()
        return .handled
      }
      .onKeyPress(keys: [.upArrow, .downArrow]) { key in go(key.key == .upArrow ? -1 : 1, self.key) }
      .focusEffectDisabled(isByMouse)
      .onChange(of: hasKeyboard) { if !hasKeyboard { isByMouse = false } }
      .id(key)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(name)
  }

  /// The heading for VoiceOver. The pointer goes through it to the heading, or one click would fold and open again.
  func triangle(isOpen: Bool, acts: [FoldButton.Act] = []) -> some View {
    FoldButton(name: name, isOpen: isOpen, press: press, acts: acts).allowsHitTesting(false)
  }
}

/// A dashed place as wide as the page, which adds to it.
private struct AddDashed: ButtonStyle {
  @State private var isOver = false

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusLg)
    configuration.label
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.link)
      .frame(maxWidth: .infinity)
      .padding(Look.space3)
      .background(isOver ? Look.activeLight : .clear, in: shape)
      .overlay { shape.strokeBorder(Look.dividerHeavy, style: Look.draftLine) }
      .contentShape(shape)
      .opacity(configuration.isPressed ? 0.7 : 1)
      .onHover { isOver = $0 }
  }
}
