import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// What goes with the note: a starter, its tags, context and links. Then its two buttons (web/NoteDetails.tsx).
struct NoteDetails: View {
  private enum List { case starters, work, map }

  let note: Observing
  let text: NoteText
  let saveStarter: () -> Void
  @State private var opened: List?

  private static let link = "Link"
  private var isBlank: Bool { note.draft.text.allSatisfy(\.isWhitespace) }

  var body: some View {
    HStack(alignment: .bottom, spacing: Look.space3) {
      Wrapping(across: 6, down: 6) {
        AddChip(name: Labels.starter) { opened = .starters }
          .popover(isPresented: isOpen(.starters), arrowEdge: .bottom) { starters }
        Parting()
        TagsPicked(
          groups: note.shown.tags, chosen: note.draft.note.tagIds,
          toggle: { id in note.change { $0.note.tagIds.toggle(id) } }, make: note.makeTag)
        Parting()
        ContextPicker(contexts: note.shown.contexts, chosen: note.draft.note.context) { context in
          note.change { $0.note.context = context }
        }
        links
      }
      Spacer(minLength: 0)
      HStack(spacing: Look.space2) {
        Button(Labels.saveAsStarter, action: saveStarter).disabled(isBlank)
        Button(Labels.add) {
          Task {
            await note.add()
            if note.staysOpen, !note.isPicking { note.takeKeyboard() }
          }
        }
        .buttonStyle(.main)
        .disabled(isBlank || note.draft.studentIds.isEmpty)
      }
      .fixedSize()
    }
  }

  private func isOpen(_ list: List) -> Binding<Bool> {
    Binding {
      opened == list
    } set: {
      if !$0, opened == list { opened = nil }
    }
  }

  /// The most used first. A press puts its sentence at the caret.
  private var starters: some View {
    let all = note.shown.starters
    let lines = all.map {
      PickLine(id: $0.id.rawValue, name: $0.text, detail: $0.tags.map(\.name).joined(separator: " · "))
    }
    return PickList(
      search: "Search starters…", groups: [PickGroup(name: "", lines: lines)],
      none: "You have no sentence starters yet.", width: 420
    ) { line in
      opened = nil
      note.put(Door.StarterId(rawValue: line.id), over: text.selectedRange())
      note.takeKeyboard()
    } foot: {
      HStack {
        if !all.isEmpty {
          Text("A starter fills the type, context and tags you haven’t set.")
            .font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        }
        Spacer(minLength: 0)
        Button(Labels.editStarters) {
          opened = nil
          note.isEditingStarters = true
        }
      }
    }
  }

  // MARK: Links

  /// The work it was opened on stays.
  private var isFixed: Bool { note.draft.about.workId != nil }

  @ViewBuilder private var links: some View {
    let (workId, lineId) = (note.draft.note.assessmentId, note.draft.note.mapLineId)
    if let workId {
      let name = note.shown.work.first { $0.id == workId }?.name ?? "Untitled"
      PickedChip(
        name: "\(Labels.assessment): \(name)", isLink: true, press: isFixed ? nil : { opened = .work },
        remove: isFixed ? nil : { note.change { $0.note.assessmentId = nil } }
      )
      .popover(isPresented: isOpen(.work), arrowEdge: .bottom) { work }
    }
    if let lineId {
      let name = note.shown.map.flatMap(\.lines).first { $0.id == lineId }?.name ?? Labels.competency
      PickedChip(
        name: "\(Labels.competency): \(name)", isLink: true, press: { opened = .map },
        remove: { note.change { $0.note.mapLineId = nil } }
      )
      .popover(isPresented: isOpen(.map), arrowEdge: .bottom) { map }
    }
    if workId == nil || lineId == nil {
      HouseMenu {
        if workId == nil { Button(Labels.assessment) { opened = .work } }
        if lineId == nil { Button(Labels.competency) { opened = .map } }
      } label: {
        AddChipFace(words: "+ \(Self.link)", hasArrow: true)
      }
      .menuKind(.bare)
      .menuIndicator(.hidden)
      .fixedSize()
      // One already picked opens its list under its own chip.
      .popover(isPresented: workId == nil ? isOpen(.work) : .constant(false), arrowEdge: .bottom) { work }
      .background {
        Color.clear.popover(isPresented: lineId == nil ? isOpen(.map) : .constant(false), arrowEdge: .bottom) { map }
      }
    }
  }

  private var work: some View {
    let lines = note.shown.work.map {
      PickLine(id: $0.id.rawValue, name: $0.name, isChosen: $0.id == note.draft.note.assessmentId)
    }
    return PickList(
      search: "Search assessments…", groups: [PickGroup(name: "", lines: lines)],
      none: "This class has no assessments yet."
    ) { line in
      opened = nil
      note.change { $0.note.assessmentId = Door.AssessmentId(rawValue: line.id) }
      note.takeKeyboard()
    }
  }

  private var map: some View {
    let groups = note.shown.map.map { section in
      PickGroup(
        name: section.name,
        lines: section.lines.map {
          PickLine(
            id: $0.id.rawValue, name: $0.name, isChosen: $0.id == note.draft.note.mapLineId, seek: section.name)
        })
    }
    return PickList(
      search: "Search competencies…", groups: groups, none: "This class has no learning map yet.", width: 340
    ) { line in
      opened = nil
      note.change { $0.note.mapLineId = Door.RowId(rawValue: line.id) }
      note.takeKeyboard()
    }
  }
}

/// The tags on a note, each with an ×, and the list to add more, which stays open for several.
struct TagsPicked: View {
  let groups: [Door.TagGroup]
  /// Tags the note has that may be in no group any more.
  var own: [Door.Tag] = []
  let chosen: [Door.TagId]
  let toggle: (Door.TagId) -> Void
  let make: (String) -> Void
  @State private var isOpen = false
  @State private var newTag = ""

  private var known: [Door.Tag] {
    let listed = groups.flatMap(\.tags)
    return listed + own.filter { one in !listed.contains { $0.id == one.id } }
  }

  var body: some View {
    RowName(Labels.tags)
    ForEach(known.filter { chosen.contains($0.id) }) { tag in
      PickedChip(name: tag.name, dot: dot(tag)) { toggle(tag.id) }
    }
    AddChip(name: Labels.addTag) { isOpen = true }
      .popover(isPresented: $isOpen, arrowEdge: .bottom) { list }
  }

  private func dot(_ tag: Door.Tag) -> Color? { Look.given(tag.colour).map { Color(nsColor: $0) } }

  private var list: some View {
    let lines = groups.map { group in
      PickGroup(
        name: group.name,
        lines: group.tags.map {
          PickLine(id: $0.id.rawValue, name: $0.name, dot: dot($0), isChosen: chosen.contains($0.id))
        })
    }
    return PickList(search: "Search tags…", groups: lines) {
      toggle(Door.TagId(rawValue: $0.id))
    } foot: {
      HStack(spacing: Look.space2) {
        TextField("\(Labels.newTag)…", text: $newTag)
          .textFieldStyle(.house)
          .accessibilityLabel(Labels.newTag)
          .onSubmit(add)
        Button("Add tag", action: add).disabled(newTag.allSatisfy(\.isWhitespace))
      }
    }
  }

  private func add() {
    guard !newTag.allSatisfy(\.isWhitespace) else { return }
    make(newTag)
    (newTag, isOpen) = ("", false)
  }
}

/// Where it was seen, or None.
struct ContextPicker: View {
  let contexts: [Rules.ContextNamed]
  let chosen: Rules.ObservationContext?
  let choose: (Rules.ObservationContext?) -> Void

  var body: some View {
    let name = contexts.first { $0.id == chosen }?.name
    RowName(Labels.context)
    HouseMenu {
      Picker(
        Labels.context,
        selection: Binding {
          chosen
        } set: {
          choose($0)
        }
      ) {
        ForEach(contexts) { Text($0.name).tag(Optional($0.id)) }
        Divider()
        Text(Labels.none).tag(Rules.ObservationContext?.none)
      }
      .pickerStyle(.inline)
      .labelsHidden()
    } label: {
      AddChipFace(words: name ?? "+ \(Labels.context)", isChosen: name != nil, hasArrow: true)
    }
    .menuKind(.bare)
    .menuIndicator(.hidden)
    .fixedSize()
    .accessibilityLabel(name.map { "\(Labels.context): \($0)" } ?? Labels.context)
  }
}

/// A line between two kinds of thing in a row (web/Chips.tsx).
struct Parting: View {
  var body: some View {
    Look.border.frame(width: 1, height: 18).padding(.horizontal, Look.space1).frame(height: 26)
  }
}
