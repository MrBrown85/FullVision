import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The Observations tab's answers: which notes show and where, and each one's card.
struct NotesRead {
  let shown: Rules.NotesShown
  let cards: [String: Rules.NoteCard]
}

/// What the teacher has noticed about the student: a way to add to it, the year at a glance, then each note
/// (features/student/web/Notes.tsx). The cards and Add Observation are the Observations page's own.
struct NotesPart: View {
  let read: NotesRead
  let model: StudentModel
  let studentId: Door.StudentId
  /// Scrolls the page to a note.
  let scroll: (Door.ObservationId) -> Void
  @State private var found: Door.ObservationId?
  @FocusState private var isSearching: Bool

  private var visit: StudentVisit { model.visit }

  var body: some View {
    let tab = read.shown
    VStack(alignment: .leading, spacing: Look.space4) {
      PartTitle(Labels.observations, size: Look.text2xl)
      // What its shorthand offers lies over what is under it.
      VStack {
        if let note = visit.note {
          NoteBoxPart(note: note, model: model, hint: Labels.noteHint)
        } else {
          ProgressView().frame(height: 150)
        }
      }
      .zIndex(1)
      TimelinePart(timeline: tab.timeline) { id in Task { await show(id) } }
      if !tab.seen.isEmpty { seen(tab) }
      bar(tab)
      list(tab)
      PartFoot(words: Labels.notesFoot, icon: "lock")
    }
    .focusedSceneValue(\.findStudents) { isSearching = true }
    .task { if visit.note == nil { visit.note = await model.noteBox() } }
    .noteWindows(visit.acts)
    // One that a link or another tab names, once it is here.
    .task(id: isHere) {
      guard isHere, let id = model.asked else { return }
      model.asked = nil
      await show(id)
    }
    .task(id: found) {
      guard found != nil, (try? await Task.sleep(for: .seconds(2))) != nil else { return }
      found = nil
    }
    .spoken(tab.empty.isEmpty ? nil : tab.empty)
  }

  private var isHere: Bool {
    model.asked.map { id in read.shown.timeline?.marks.contains { $0.id == id } == true } ?? false
  }

  /// Goes to a note, clearing whatever hides it, and highlights it a moment.
  private func show(_ id: Door.ObservationId) async {
    let asks = try? await model.desk.door.rules.asksToShow(
      model.classId, studentId: studentId, id: id, asks: visit.asks, uncovered: Array(visit.acts.uncovered))
    if let asks, asks != visit.asks {
      visit.asks = asks
      // The list is read again before the note is in it.
      try? await Task.sleep(for: .milliseconds(150))
    }
    found = id
    scroll(id)
  }

  /// Each competency with how many notes it has. A press shows only its notes, and again shows all.
  private func seen(_ tab: Rules.NotesShown) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
        PartTitle(Labels.seenInClass, size: Look.textLg, level: .h3)
        Text(Labels.pickCompetency).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      ShowChips(
        label: Labels.seenInClass, chips: tab.seen.map { .init(id: $0.id, name: $0.name, count: $0.count) },
        chosen: visit.asks.line
      ) { visit.asks.line = $0 == visit.asks.line ? "" : $0 }
      if !tab.unseen.isEmpty { Text(tab.unseen).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
    }
  }

  private func bar(_ tab: Rules.NotesShown) -> some View {
    Wrapping(across: Look.space3, down: Look.space2) {
      PartTitle(Labels.notes, size: Look.textLg, level: .h3)
      if !visit.asks.line.isEmpty {
        OnlyChip(
          name: tab.seen.first { $0.id == visit.asks.line }?.name ?? "", spoken: Labels.showEveryCompetency
        ) { visit.asks.line = "" }
      }
      ShowChips(chips: tab.types.map { .init(id: $0.id, name: $0.name, count: $0.count) }, chosen: visit.asks.type) {
        visit.asks.type = $0
      }
      TextField(Labels.searchNotes, text: Bindable(visit).asks.search)
        .textFieldStyle(.search)
        .frame(width: 200)
        .focused($isSearching)
        .onExitCommand { visit.asks.search = "" }
        .overlay(alignment: .trailing) {
          if !visit.asks.search.isEmpty {
            Button {
              visit.asks.search = ""
            } label: {
              Image(systemName: "xmark.circle.fill").foregroundStyle(Look.text3).padding(.horizontal, 6)
            }
            .buttonStyle(.bare)
            .help(Labels.clearSearch)
            .accessibilityLabel(Labels.clearSearch)
          }
        }
    }
  }

  /// A press on a card's type, or on one of its tags, narrows this list.
  private var by: CardFilters {
    CardFilters(
      type: { _, type in visit.asks.type = Rules.NoteFilter(rawValue: type.rawValue) ?? .all },
      tag: { card, tag in visit.asks.search = card.tags.first { $0.id == tag }?.name ?? "" })
  }

  @ViewBuilder private func list(_ tab: Rules.NotesShown) -> some View {
    ForEach(tab.months, id: \.name) { month in
      VStack(alignment: .leading, spacing: Look.space2) {
        PartTitle(month.name, size: Look.textSm, level: .h4).foregroundStyle(Look.text2)
        ForEach(month.notes) { note in
          if let card = read.cards[note.key] {
            // Every note here is the same student's: its day tells them apart.
            ObservationCard(
              card: card, acts: visit.acts, by: by, heading: note.day, isRevealed: found == note.id
            )
            .id(note.id)
          }
        }
      }
    }
    if !tab.empty.isEmpty {
      HStack(spacing: Look.space2) {
        Text(tab.empty).foregroundStyle(Look.text2)
        if tab.canShowAll { GoButton(Labels.showAllNotes) { (visit.asks.type, visit.asks.line) = (.all, "") } }
      }
      .padding(.vertical, Look.space5)
    }
  }
}

/// The Observations page's own box, for one student.
struct NoteBoxPart: View {
  let note: Observing
  let model: StudentModel
  var hint = Rules.ObservationsLabels.whatNoticed

  var body: some View {
    NoteStrip(note: note, hint: hint)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, 10)
      .background(Look.surface, in: .rect(cornerRadius: Look.radius))
      .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
      .zIndex(1)
      .onChange(of: note.flagged) { Task { await model.tellFlagged(note) } }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.addObservation)
  }
}
