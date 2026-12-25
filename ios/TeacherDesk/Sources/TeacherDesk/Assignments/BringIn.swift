import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Another class's work, to copy into this one (web/BringIn.tsx).
struct BringIn: View {
  let classId: Door.ClassId
  let add: (Rules.BringAsked) -> Void
  @Environment(Desk.self) private var desk
  @Environment(\.shutsBox) private var dismiss
  @State private var asked: Rules.BringAsked?
  @State private var shown: Rules.BringShown?
  /// The classes that have loaded.
  @State private var here: Set<Door.ClassId> = []

  private struct Read: Equatable {
    let version: Int
    let asked: Rules.BringAsked?
    let isHere: Bool
  }

  private var isHere: Bool { asked.map { here.contains($0.from) } ?? false }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(Labels.addFromClass).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      if let shown, let asked {
        Text(shown.about).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
        tools(shown, asked)
        list(shown, asked)
        foot(shown, asked)
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .padding(Look.space5)
    .frame(width: 860, height: 620)
    .task { asked = (try? await desk.door.rules.bringStarted(classId)) ?? nil }
    .task(id: asked?.from) {
      guard let from = asked?.from else { return }
      try? await desk.door.lookInClass(from)
      here.insert(from)
    }
    .task(id: Read(version: desk.version, asked: asked, isHere: isHere)) {
      guard let asked else { return }
      let now = try? await desk.door.rules.readBringShown(classId, asked: asked, isHere: isHere)
      if !Task.isCancelled, let now { shown = now }
    }
  }

  private func tools(_ shown: Rules.BringShown, _ asked: Rules.BringAsked) -> some View {
    HStack(spacing: Look.space3) {
      HousePicker(
        Labels.from,
        selection: Binding {
          asked.from
        } set: { from in
          Task { self.asked = try? await desk.door.rules.bringFrom(from) }
        }
      ) { ForEach(shown.classes) { Text($0.name).tag($0.id) } }
      .fixedSize()
      TextField(Labels.search, text: ask(\.search, "")).textFieldStyle(.search)
        .accessibilityLabel(Labels.searchThere)
      choice(Labels.category, shown.categories, \.category)
      choice(Labels.module, shown.modules, \.module)
    }
  }

  @ViewBuilder private func choice(
    _ name: String, _ offers: [Rules.BringOffer], _ path: WritableKeyPath<Rules.BringAsked, String>
  ) -> some View {
    if !offers.isEmpty {
      HousePicker(name, selection: ask(path, "")) { ForEach(offers) { Text($0.name).tag($0.id) } }.labelsHidden()
        .fixedSize()
    }
  }

  private func ask<Value>(_ path: WritableKeyPath<Rules.BringAsked, Value>, _ none: Value) -> Binding<Value> {
    Binding {
      asked?[keyPath: path] ?? none
    } set: {
      asked?[keyPath: path] = $0
    }
  }

  private func list(_ shown: Rules.BringShown, _ asked: Rules.BringAsked) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      columns {
        Toggle(
          Labels.selectAllThere,
          isOn: Binding {
            shown.isAllTicked
          } set: {
            tick(nil, $0)
          }
        )
        .toggleStyle(.houseTick)
        .disabled(!shown.mayTickAll)
      } _: {
        [Labels.category, Labels.scoring, Labels.dateAssigned]
      }
      .fontWeight(.semibold)
      Divider()
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 0) {
          ForEach(shown.rows) { row($0) }
          if !shown.none.isEmpty {
            HStack(spacing: Look.space1) {
              Text(shown.none).foregroundStyle(Look.text2)
              if shown.canShowAll {
                Button(Labels.showEvery) {
                  var all = asked
                  (all.search, all.category, all.module) = ("", "", "")
                  self.asked = all
                }
                .buttonStyle(.bare).foregroundStyle(Look.link)
              }
            }
            .padding(Look.space4)
          }
        }
      }
      .accessibilityLabel(Labels.toAdd)
    }
    .background { RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface).strokeBorder(Look.border) }
    .frame(maxHeight: .infinity)
  }

  /// A click anywhere on a row ticks it, and with Shift every row from the last one ticked.
  private func row(_ row: Rules.BringLine) -> some View {
    columns {
      Toggle(
        isOn: Binding {
          row.isTicked
        } set: {
          tick(row.id, $0)
        }
      ) {
        HStack(spacing: Look.space2) {
          Text(row.title).bold().lineLimit(1)
          if row.isDraft { Chip(words: Labels.draft) }
          if !row.stands.isEmpty { Chip(words: row.stands) }
          if row.isSameTitle {
            Chip(words: Labels.sameTitle, ink: Look.demoPillText, fill: Look.demoPillBg).help(Labels.sameTitleTip)
          }
        }
      }
      .toggleStyle(.houseTick)
    } _: {
      [row.category, row.scoring, row.day]
    }
    .contentShape(.rect)
    .onTapGesture { if row.canTick { tick(row.id, !row.isTicked) } }
    .background(row.isTicked ? Look.activeLight : .clear)
    .disabled(!row.canTick)
    .opacity(row.canTick ? 1 : 0.6)
  }

  private func columns(@ViewBuilder _ first: () -> some View, _ rest: () -> [String]) -> some View {
    let words = rest()
    return HStack(spacing: Look.space3) {
      first().frame(maxWidth: .infinity, alignment: .leading)
      ForEach(Array(words.enumerated()), id: \.offset) { index, word in
        Text(word).lineLimit(1).frame(width: index == 2 ? 100 : 160, alignment: .leading)
      }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 6)
  }

  private func tick(_ id: Door.AssessmentId?, _ isOn: Bool) {
    guard let asked else { return }
    let isRun = NSEvent.modifierFlags.contains(.shift)
    Task {
      let next = try? await desk.door.rules.bringTicked(classId, asked: asked, id: id, isOn: isOn, isRun: isRun)
      if let next { self.asked = next }
    }
  }

  private func foot(_ shown: Rules.BringShown, _ asked: Rules.BringAsked) -> some View {
    HStack(spacing: Look.space2) {
      Text(shown.status).foregroundStyle(Look.text2).spoken(shown.status)
      if !asked.ticked.isEmpty {
        Button(Labels.clear) {
          var none = asked
          (none.ticked, none.leftOut) = ([], 0)
          self.asked = none
        }
        .buttonStyle(.bare).foregroundStyle(Look.link)
      }
      Spacer(minLength: 0)
      Button(Labels.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      Button(shown.add) { add(asked) }.keyboardShortcut(.defaultAction).disabled(asked.ticked.isEmpty)
    }
  }
}
