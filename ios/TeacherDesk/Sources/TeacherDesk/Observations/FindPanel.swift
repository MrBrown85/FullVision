import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// What the feed can be filtered by, one list under the other: Tag with its search, Type, Date, Context
/// (web/FindPanel.tsx). It stays open while boxes are ticked. The arrow keys move and Space ticks, as in the Gradebook's.
struct FindPanel: View {
  private enum Choice: Hashable {
    case tag(Door.TagId)
    case type(Rules.ObservationType)
    case date(Rules.DateChoice)
    case context(Rules.ObservationContext)
  }

  /// What the lists are read for.
  private struct Asked: Hashable {
    let typed: String
    let version: Int
  }

  let model: ObservationsModel
  @State private var lists: Rules.NoteLists?
  @State private var typed = ""
  @State private var chosen: Choice?
  @FocusState private var isInList: Bool

  var body: some View {
    VStack(spacing: 0) {
      TextField("\(Labels.searchTags)…", text: $typed)
        .textFieldStyle(.roundedBorder)
        .accessibilityLabel(Labels.searchTags)
        .onKeyPress(.downArrow) { goIn(at: choices.first) }
        .onKeyPress(.upArrow) { goIn(at: choices.last) }
        .padding(Look.space2)
      list.reads(Asked(typed: typed, version: model.desk.version)) {
        let now = try await model.desk.door.rules.noteLists(model.classId, typed: typed)
        if !Task.isCancelled { lists = now }
      }
      if model.filters.date == .custom {
        Divider()
        // Not in the list, whose keys would be pressed with theirs.
        VStack(spacing: Look.space1) {
          DayPicked(name: Labels.from, day: model.filters.from) { pick(.from, $0) }
          DayPicked(name: Labels.to, day: model.filters.to) { pick(.to, $0) }
        }
        .padding(Look.space2)
      }
      Divider()
      HStack {
        Spacer()
        Button(Labels.clearFilters) { model.filter { try await $0.cleared($1) } }
          .disabled(model.shown?.isFiltered != true)
      }
      .padding(Look.space2)
    }
    .frame(width: 300)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.filter)
    // The box chosen may have gone from the list, and Space would tick it unseen.
    .onChange(of: typed) { chosen = nil }
  }

  /// Every row, from the top down.
  private var choices: [Choice] {
    guard let lists else { return [] }
    return lists.tags.flatMap { $0.tags.map { .tag($0.id) } } + lists.types.map { .type($0.id) }
      + lists.dates.map { .date($0.id) } + lists.contexts.map { .context($0.id) }
  }

  private func goIn(at choice: Choice?) -> KeyPress.Result {
    guard let choice else { return .ignored }
    (chosen, isInList) = (choice, true)
    return .handled
  }

  private var list: some View {
    List(selection: $chosen) {
      if let lists {
        ForEach(lists.tags, id: \.name) { group in
          Section(group.name) { ForEach(group.tags, id: \.id) { box(.tag($0.id), $0.name, dot: $0.colour) } }
        }
        Section(Labels.type) { ForEach(lists.types, id: \.id) { box(.type($0.id), $0.name, dot: $0.colour) } }
        // One choice, and VoiceOver says so.
        Section(Labels.date) {
          ForEach(lists.dates, id: \.id) { date in
            box(.date(date.id), date.name).accessibilityRepresentation { one(.date(date.id), date.name) }
          }
        }
        Section(Labels.context) { ForEach(lists.contexts, id: \.id) { box(.context($0.id), $0.name) } }
      }
    }
    .listStyle(.sidebar)
    .scrollContentBackground(.hidden)
    .environment(\.defaultMinListRowHeight, 28)
    // With the bar above it and the foot, this keeps it inside a window 600 points high.
    .frame(height: 320)
    .focused($isInList)
    // Round from one end to the other.
    .onKeyPress(.downArrow) { chosen == choices.last ? goIn(at: choices.first) : .ignored }
    .onKeyPress(.upArrow) { chosen == choices.first ? goIn(at: choices.last) : .ignored }
    .onKeyPress(.space) {
      // With nothing chosen it is still taken: left to the list, it is AppKit's own click.
      if let chosen { tick(chosen) }
      return .handled
    }
  }

  private func one(_ choice: Choice, _ name: String) -> some View {
    Picker(
      name,
      selection: Binding {
        isOn(choice)
      } set: { _ in
        tick(choice)
      }
    ) { Text(name).tag(true) }
    .pickerStyle(.radioGroup)
    .labelsHidden()
  }

  private func box(_ choice: Choice, _ name: String, dot: String = "") -> some View {
    Toggle(
      isOn: Binding {
        isOn(choice)
      } set: { _ in
        tick(choice)
      }
    ) {
      HStack(spacing: Look.space2) {
        if let colour = Look.given(dot) { Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8) }
        Text(name).lineLimit(1)
      }
    }
    .toggleStyle(.checkbox)
    .tag(choice)
  }

  private func isOn(_ choice: Choice) -> Bool {
    switch choice {
    case .tag(let id): model.filters.tags.contains(id)
    case .type(let type): model.filters.types.contains(type)
    case .date(let date): model.filters.date == date
    case .context(let context): model.filters.contexts.contains(context)
    }
  }

  private func tick(_ choice: Choice) {
    switch choice {
    case .tag(let id): model.filter(tag: id)
    case .type(let type): model.filter(type: type)
    case .date(let date): model.filter { try await $0.withDate($1, choice: date) }
    case .context(let context): model.filter { try await $0.contextTicked($1, context: context) }
    }
  }

  private func pick(_ side: Rules.RangeSide, _ day: String) {
    model.filter { try await $0.withRange($1, side: side, day: day) }
  }
}

/// A day that can be left out: unticked, there is none.
struct DayPicked: View {
  let name: String
  /// "2026-11-02", or ''.
  let day: String
  /// The first that can be picked.
  var first = ""
  let pick: (String) -> Void

  private static let written = Date.ISO8601FormatStyle(timeZone: .current).year().month().day()

  var body: some View {
    HStack {
      Toggle(
        name,
        isOn: Binding {
          !day.isEmpty
        } set: {
          pick($0 ? max(Date.now.formatted(Self.written), first) : "")
        }
      )
      .toggleStyle(.checkbox)
      .fixedSize()
      Spacer(minLength: 0)
      if let date = try? Self.written.parse(day) {
        DatePicker(
          name,
          selection: Binding {
            date
          } set: {
            pick($0.formatted(Self.written))
          }, in: ((try? Self.written.parse(first)) ?? .distantPast)..., displayedComponents: .date
        )
        .labelsHidden()
        .accessibilityLabel(name)
      }
    }
  }
}
