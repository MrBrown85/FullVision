import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// What the feed can be filtered by, in three lists side by side: Tag with its search, Type, then Date over Context
/// (web/FindPanel.tsx). It stays open while boxes are ticked.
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

  var body: some View {
    VStack(spacing: 0) {
      HStack(alignment: .top, spacing: 0) {
        TickList(name: Labels.tag) {
          TextField("\(Labels.searchTags)…", text: $typed)
            .textFieldStyle(.roundedBorder)
            .accessibilityLabel(Labels.searchTags)
        } rows: {
          ForEach(lists?.tags ?? [], id: \.name) { group in
            ListHeading(group.name)
            ForEach(group.tags, id: \.id) { tick(.tag($0.id), $0.name, dot: $0.colour) }
          }
        }
        TickList(name: Labels.type) {
          ForEach(lists?.types ?? [], id: \.id) { tick(.type($0.id), $0.name, dot: $0.colour) }
        }
        .overlay(alignment: .leading) { Look.dividerMedium.frame(width: 1) }
        TickList(name: Labels.date) {
          ForEach(lists?.dates ?? [], id: \.id) { tick(.date($0.id), $0.name, isOne: true) }
          if model.filters.date == .custom {
            VStack(spacing: Look.space1) {
              DayPicked(name: Labels.from, day: model.filters.from) { pick(.from, $0) }
              DayPicked(name: Labels.to, day: model.filters.to) { pick(.to, $0) }
            }
            .font(.system(size: Look.textSm))
            .padding(EdgeInsets(top: 0, leading: 38, bottom: 2, trailing: Look.space3))
          }
          ListHeading(Labels.context)
          ForEach(lists?.contexts ?? [], id: \.id) { tick(.context($0.id), $0.name) }
        }
        .overlay(alignment: .leading) { Look.dividerMedium.frame(width: 1) }
      }
      .fixedSize(horizontal: false, vertical: true)
      Look.dividerMedium.frame(height: 1)
      HStack {
        Spacer()
        Button(Labels.clearFilters) { model.filter { try await $0.cleared($1) } }
          .buttonStyle(.plain)
          .font(.system(size: Look.textSm, weight: .semibold))
          .foregroundStyle(Look.link)
          .padding(.horizontal, Look.space3)
          .frame(height: 32)
          .disabled(model.shown?.isFiltered != true)
          .opacity(model.shown?.isFiltered == true ? 1 : 0.45)
      }
      .padding(Look.space2)
    }
    .foregroundStyle(Look.text)
    .background(Look.surface)
    .reads(Asked(typed: typed, version: model.desk.version)) {
      let now = try await model.desk.door.rules.noteLists(model.classId, typed: typed)
      if !Task.isCancelled { lists = now }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.filter)
  }

  private func tick(_ choice: Choice, _ name: String, dot: String = "", isOne: Bool = false) -> some View {
    TickRow(name: name, dot: dot, isOn: isOn(choice), isOne: isOne) { tick(choice) }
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
