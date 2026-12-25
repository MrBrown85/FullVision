import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// The teacher's sentence starters, and what each button does. One is edited at a time, and what was typed in it is
/// dropped when another is opened (features/observations/model/myStarters.ts).
@MainActor @Observable
final class StartersModel {
  /// The form that is open: a starter's, or a new one's.
  enum Form: Equatable { case new, starter(String) }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var shown: Rules.StartersPage?
  private(set) var open: Form?
  var typed = Door.NewStarter(text: "", type: nil, context: nil, tagIds: [])
  private(set) var isFull = false

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  func read() async throws {
    let now = try await desk.door.rules.readStartersPage(classId)
    if !Task.isCancelled, shown != now { shown = now }
  }

  func show(_ starter: Door.MyStarter?) {
    isFull = false
    typed = Door.NewStarter(
      text: starter?.text ?? "", type: starter?.type, context: starter?.context,
      tagIds: starter?.tags.map(\.id) ?? [])
    open = starter.map { .starter($0.key) } ?? .new
  }

  func cancel() { open = nil }

  func save(_ starter: Door.MyStarter?) {
    guard !typed.text.allSatisfy(\.isWhitespace) else { return }
    let words = typed
    open = nil
    act { door in
      if let starter { return try await door.changeStarter(starter.id, starter: words) }
      return try await door.addStarter(words) != nil
    }
  }

  func move(_ starter: Door.MyStarter, by: Int) { act { try await $0.moveStarter(starter.id, by: by) } }
  func addSuggested() { act { try await $0.addSuggestedStarters() } }
  func remove(_ starter: Door.MyStarter) { act { try await $0.removeStarter(starter.id) } }

  /// False from the door: this Mac has no room to keep it.
  private func act(_ does: @escaping (Door) async throws -> Bool) {
    Task {
      isFull = (try? await does(desk.door)) == false
      try? await read()
    }
  }
}

/// My Sentence Starters: to add, change, put in order and delete (features/observations/web/MyStarters.tsx).
struct MyStarters: View {
  let desk: Desk
  @State private var model: StartersModel
  @State private var deleting: Door.MyStarter?
  @State private var question = ""

  init(desk: Desk, classId: Door.ClassId) {
    self.desk = desk
    _model = State(initialValue: StartersModel(desk, classId))
  }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space4) {
          if desk.place == .starters {
            Button(Labels.observations, systemImage: "chevron.left") { desk.place = .page(.observations) }
              .buttonStyle(.plain)
              .foregroundStyle(Look.link)
          }
          head
          if let shown = model.shown { page(shown) }
        }
        .padding(Look.space4)
        .frame(maxWidth: 860, alignment: .leading)
        .frame(maxWidth: .infinity)
      }
    }
    .reads(desk.version) { try await model.read() }
    // On its own page it has the whole window: a teacher's starters are no class's.
    .onAppear { if desk.place == .starters { desk.isListAway = true } }
    .onDisappear { desk.isListAway = false }
    .foregroundStyle(Look.text)
    .confirmationDialog(Labels.deleteStarter, isPresented: isDeleting, presenting: deleting) { starter in
      Button(Labels.deleteStarter, role: .destructive) { model.remove(starter) }
      Button(Shared.cancel, role: .cancel) {}
    } message: { _ in
      Text(question)
    }
  }

  private var isDeleting: Binding<Bool> {
    Binding {
      deleting != nil
    } set: {
      if !$0 { deleting = nil }
    }
  }

  @ViewBuilder private var head: some View {
    HStack(alignment: .top) {
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(Labels.myStarters)
          .font(.system(size: Look.text2xl, weight: .bold)).accessibilityAddTraits(.isHeader)
          .accessibilityHeading(.h1)
        Text(Labels.aboutStarters).foregroundStyle(Look.text2)
      }
      Spacer(minLength: Look.space3)
      if model.open != .new, model.shown?.canAdd == true {
        Button(Labels.addStarter) { model.show(nil) }.buttonStyle(.borderedProminent)
      }
    }
    Label {
      Text("\(Labels.starterMenus) \(Text(Labels.saveAsStarter).bold()).")
    } icon: {
      Image(systemName: "info.circle").foregroundStyle(Look.link)
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
  }

  @ViewBuilder private func page(_ shown: Rules.StartersPage) -> some View {
    if model.open == .new { StarterForm(model: model, page: shown, starter: nil) }
    if shown.isLost {
      NothingToShow(title: Labels.startersNotLoaded, hint: Labels.startersNotLoadedHint) {
        Task { try? await desk.door.trySavingAgain() }
      }
    }
    if shown.isChecking { NothingToShow(title: Labels.checking) }
    if !shown.suggested.isEmpty { suggested(shown) }
    if !shown.starters.isEmpty { table(shown) }
    if model.isFull { Text(Labels.deviceFull).foregroundStyle(Look.danger).spoken(Labels.deviceFull) }
  }

  /// The six a teacher with none can begin with.
  private func suggested(_ shown: Rules.StartersPage) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(Labels.noStarters)
      ForEach(shown.suggested) { starter in
        words(starter.text, type: starter.type, context: starter.context, tags: starter.tags, in: shown)
        Divider()
      }
      Button(Labels.addTheseStarters) { model.addSuggested() }.buttonStyle(.borderedProminent)
    }
    .padding(Look.space5)
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(Paper())
  }

  @ViewBuilder private func table(_ shown: Rules.StartersPage) -> some View {
    VStack(spacing: 0) {
      HStack {
        Text(Labels.starter)
        Spacer()
        Text(Labels.timesUsed).padding(.trailing, 150)
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.text2)
      .padding(.horizontal, Look.space4)
      .frame(height: 34)
      ForEach(shown.starters, id: \.key) { starter in
        Divider()
        if model.open == .starter(starter.key) {
          StarterForm(model: model, page: shown, starter: starter)
        } else {
          row(starter, in: shown)
        }
      }
    }
    .modifier(Paper())
    Text(Labels.starterOrder).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
  }

  private func row(_ starter: Door.MyStarter, in shown: Rules.StartersPage) -> some View {
    HStack(spacing: Look.space3) {
      words(starter.text, type: starter.type, context: starter.context, tags: starter.tags, in: shown)
      Spacer(minLength: 0)
      Text("\(Int(starter.uses))").monospacedDigit().foregroundStyle(Look.text2).frame(width: 40, alignment: .trailing)
      HStack(spacing: Look.space1) {
        act("arrow.up", "Move up", starter) { model.move(starter, by: -1) }
          .disabled(starter.key == shown.starters.first?.key)
        act("arrow.down", "Move down", starter) { model.move(starter, by: 1) }
          .disabled(starter.key == shown.starters.last?.key)
        Button("Edit") { model.show(starter) }.accessibilityLabel("Edit: \(starter.text)")
        act("xmark", "Delete", starter) { delete(starter) }
      }
      .controlSize(.small)
      .fixedSize()
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 10)
  }

  private func act(_ icon: String, _ name: String, _ starter: Door.MyStarter, _ does: @escaping () -> Void)
    -> some View
  {
    Button(action: does) { Image(systemName: icon) }
      .help(name)
      .accessibilityLabel("\(name): \(starter.text)")
  }

  private func delete(_ starter: Door.MyStarter) {
    Task {
      guard let words = try? await desk.door.rules.deleteWords(starter.text) else { return }
      (question, deleting) = (words, starter)
    }
  }

  private func words(
    _ text: String, type: Door.ObservationType?, context: Door.ObservationContext?, tags: [Door.Tag],
    in shown: Rules.StartersPage
  ) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(text).font(.system(size: Look.textMd)).fixedSize(horizontal: false, vertical: true)
      Wrapping(across: 6, down: Look.space1) {
        if let type {
          StarterPill(words: shown.types.first { $0.id == type }?.name ?? "", dot: Self.colour(type))
        }
        if let context { StarterPill(words: shown.contexts.first { $0.id == context }?.name ?? "") }
        ForEach(tags) { StarterPill(words: $0.name, dot: Look.given($0.colour).map { Color(nsColor: $0) }) }
      }
    }
  }

  fileprivate static func colour(_ type: Door.ObservationType) -> Color {
    switch type {
    case .strength: Look.score3
    case .growth: Look.active
    case .concern: Look.score2
    case .note: Look.obsNote
    }
  }
}

private struct StarterPill: View {
  let words: String
  var dot: Color?

  var body: some View {
    HStack(spacing: Look.space1) {
      if let dot { Circle().fill(dot).frame(width: 6, height: 6) }
      Text(words)
    }
    .font(.system(size: Look.textXs, weight: .medium))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space2)
    .frame(height: 20)
    .background(Look.overlayHover, in: .capsule)
  }
}

/// Writes a new starter, or changes one. In the words, Return saves and Escape cancels.
private struct StarterForm: View {
  @Bindable var model: StartersModel
  let page: Rules.StartersPage
  let starter: Door.MyStarter?
  @FocusState private var isInWords: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(starter == nil ? Labels.newStarter : Labels.editStarter).font(
        .system(size: Look.textBase, weight: .semibold))
      TextField(
        starter == nil ? Labels.newStarter : Labels.editStarter, text: $model.typed.text,
        prompt: Text(Labels.starterExample)
      )
      .textFieldStyle(.roundedBorder)
      .labelsHidden()
      .focused($isInWords)
      .onSubmit { model.save(starter) }
      .onExitCommand { model.cancel() }
      HStack(spacing: Look.space4) {
        Picker(Labels.type, selection: $model.typed.type) {
          Text(Labels.noType).tag(Door.ObservationType?.none)
          ForEach(page.types) { Text($0.name).tag(Optional($0.id)) }
        }
        Picker(Labels.context, selection: $model.typed.context) {
          Text(Labels.noContext).tag(Door.ObservationContext?.none)
          ForEach(page.contexts) { Text($0.name).tag(Optional($0.id)) }
        }
      }
      .fixedSize()
      ForEach(page.tagGroups, id: \.self) { group in
        VStack(alignment: .leading, spacing: Look.space1) {
          Text(group.name).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
          Wrapping(across: 6, down: 6) {
            ForEach(group.tags) { tag in Toggle(tag.name, isOn: has(tag.id)).toggleStyle(.button).controlSize(.small) }
          }
        }
      }
      HStack {
        Button(starter == nil ? Labels.addStarter : "Save") { model.save(starter) }
          .buttonStyle(.borderedProminent)
          .disabled(model.typed.text.allSatisfy(\.isWhitespace))
        Button(Shared.cancel) { model.cancel() }
      }
    }
    .padding(Look.space4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.surface2, in: .rect(cornerRadius: Look.radius))
    .onAppear { isInWords = true }
  }

  private func has(_ tag: Door.TagId) -> Binding<Bool> {
    Binding {
      model.typed.tagIds.contains(tag)
    } set: { isOn in
      model.typed.tagIds.removeAll { $0 == tag }
      if isOn { model.typed.tagIds.append(tag) }
    }
  }
}

/// The page over a note being written, which waits under it.
struct StartersSheet: View {
  let classId: Door.ClassId
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(spacing: 0) {
      MyStarters(desk: desk, classId: classId)
      Divider()
      HStack {
        Spacer()
        Button(Labels.close) { dismiss() }.keyboardShortcut(.cancelAction)
      }
      .padding(Look.space4)
    }
    .frame(width: 760, height: 560)
    .background(Look.bgSecondary)
  }
}
