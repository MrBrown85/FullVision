import FullVisionKit
import SwiftUI
import TeacherKit

/// What the Observe composer holds: a new observation, or a saved one being changed, and who asked for the keyboard.
/// Faces, Write Your Own… and a student's + Observe put a student in it.
@MainActor @Observable
final class ObsComposing {
  var draft = Rules.Draft.blank(in: Door.ClassId(rawValue: ""))
  /// Also Save as Starter.
  var keepsStarter = false
  /// A saved observation in the composer for Edit; nil while it holds a new one.
  private(set) var editing: Rules.PhoneFeedNote?
  /// The words being edited are a private note's, and wait for Show.
  var isCovered = false
  /// Something outside the words asks for the keyboard; the words let go of it once they have it.
  var calling = false
  /// The keyboard is on the words.
  var writing = false
  /// The list on screen over the feed.
  var picking: ObsPicking?
  /// Sweep is over the feed, so there is no box to write in.
  var sweeping = false
  /// The new one, set aside while a saved one is edited.
  private var aside: Rules.Draft?

  /// The card is open: writing, choosing from a list, or holding something. Otherwise Search is there.
  var open: Bool { writing || calling || picking != nil || editing != nil || !draft.isBlank || keepsStarter }

  /// In another class the words stay, and what was picked from the last one goes.
  func enter(_ classId: Door.ClassId) {
    guard draft.about.classId != classId else { return }
    if editing != nil { stopEditing() }
    let text = draft.text
    draft = .blank(in: classId)
    draft.text = text
  }

  func write() { calling = true }

  func write(for student: Door.StudentId) {
    if editing == nil, !draft.studentIds.contains(student) { draft.studentIds.append(student) }
    calling = true
  }

  func edit(_ note: Rules.PhoneFeedNote) {
    if editing == nil { aside = draft }
    editing = note
    draft = .blank(in: draft.about.classId)
    draft.studentIds = [note.card.studentId]
    (draft.text, draft.note.type) = (note.words.text, note.words.type)
    (draft.note.context, draft.note.tagIds) = (note.words.context, note.words.tagIds)
    isCovered = note.card.isCovered
    calling = !isCovered
  }

  func stopEditing() {
    isCovered = false
    draft = aside ?? .blank(in: draft.about.classId)
    (aside, editing) = (nil, nil)
  }
}

/// Where an observation is written, as a text is (docs/decisions/2026-12-20-iphone-observe-composer.md): a
/// card on the keyboard with who it is about and what is set above the words, and the kind, Starters, Tags, Speak, ⋯
/// and send below them (teacher-mobile/tab-observe.ts, presentNewObsSheet and presentEditObsSheet).
struct ObsComposer: View {
  let composing: ObsComposing
  let roster: [Door.Student]
  let box: Rules.PhoneBox?
  /// Delete, for a saved observation in the composer: the feed asks first.
  let delete: (Rules.NoteCard) -> Void
  @Environment(Teacher.self) private var teacher
  @FocusState private var writing: Bool
  /// Whose words these are, though they have been signed out by the time the composer goes.
  @State private var writer = ""
  @State private var toFlag: [Door.Student]?
  @State private var added = false
  @State private var busy = false
  @State private var failure: String?

  private var draft: Rules.Draft { composing.draft }
  private var editing: Rules.PhoneFeedNote? { composing.editing }
  private var ready: Bool {
    !draft.studentIds.isEmpty && !draft.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !busy
  }

  var body: some View {
    @Bindable var composing = composing
    // Always there, though empty at rest: it keeps the unsent words, and shows what a save opens.
    VStack(spacing: 0) {
      if composing.open {
        card.padding(.horizontal, 12).padding(.vertical, 8).transition(.opacity)
      }
    }
    .animation(.snappy(duration: 0.25), value: composing.open)
    .onChange(of: writing) { composing.writing = writing }
    .onChange(of: composing.writing) { if !composing.writing { writing = false } }
    .task(id: teacher.classID) {
      writer = teacher.userID ?? ""
      if let openClass = teacher.openClass { composing.enter(openClass) }
      if draft.text.isEmpty, editing == nil { composing.draft.text = teacher.unsent[writer] ?? "" }
    }
    .onDisappear {
      composing.writing = false
      if editing == nil { teacher.unsent[writer] = draft.text }
    }
    .sensoryFeedback(.success, trigger: added)
    .sheet(item: $composing.picking) {
      ObsPickSheet(picking: $0, draft: $composing.draft, roster: roster, box: box)
    }
    .sheet(isPresented: .presence($toFlag)) {
      NavigationStack { FlagOffer(students: toFlag ?? []) { toFlag = nil } }
    }
  }

  // MARK: The card

  private var card: some View {
    @Bindable var composing = composing
    return VStack(alignment: .leading, spacing: 10) {
      if let editing { editingLine(editing.card, editing.notice) }
      ObsWho(
        students: roster.filter { draft.studentIds.contains($0.id) }, fixed: editing != nil,
        remove: { id in composing.draft.studentIds.removeAll { $0 == id } }, add: { composing.picking = .students })
      ObsSet(
        draft: $composing.draft, keepsStarter: $composing.keepsStarter, box: box,
        fromReflection: editing?.isFromReflection == true)
      if composing.isCovered {
        HStack {
          Text("Hidden on screen.").foregroundStyle(Color.ink2)
          Button("Show") { (composing.isCovered, composing.calling) = (false, true) }.fontWeight(.semibold)
        }
        .frame(minHeight: 44)
      } else {
        words
      }
      if let failure { Text(failure).font(.footnote).foregroundStyle(Color.ink) }
      tools
    }
    .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 6)
    // Solid, as Messages' field is, and as Bulletins' composer is.
    .background(.white, in: .rect(cornerRadius: 26))
    .overlay(RoundedRectangle(cornerRadius: 26).stroke(Color.hairline, lineWidth: 0.5))
    .shadow(color: .black.opacity(0.08), radius: 10, y: 2)
  }

  private var words: some View {
    @Bindable var composing = composing
    return TextField("What did you notice?", text: $composing.draft.text, axis: .vertical)
      .lineLimit(1...7).font(.body).focused($writing).accessibilityLabel("Observation")
      .frame(minHeight: 24)
      .task(id: composing.calling) {
        guard composing.calling else { return }
        // Both at once: with neither, the card would close before the keyboard came.
        (writing, composing.writing) = (true, true)
        composing.calling = false
      }
  }

  private func editingLine(_ card: Rules.NoteCard, _ notice: String) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack {
        Label("Editing \(card.name)’s Observation", systemImage: "pencil").font(.footnote.weight(.semibold))
          .foregroundStyle(Color.ink2).lineLimit(1)
        Spacer()
        Button {
          composing.stopEditing()
          writing = false
          delete(card)
        } label: {
          Image(systemName: "trash").font(.footnote.weight(.semibold)).foregroundStyle(.red)
            .frame(width: 32, height: 24).contentShape(.rect)
        }
        .accessibilityLabel("Delete Observation")
        Button {
          composing.stopEditing()
          writing = false
        } label: {
          Image(systemName: "xmark").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
            .frame(width: 32, height: 24).contentShape(.rect)
        }
        .accessibilityLabel("Stop Editing")
      }
      if !notice.isEmpty { Text(notice).font(.footnote).foregroundStyle(Color.ink) }
    }
  }

  /// The four kinds as dots, then what is added from a list, then send: a comment box's row.
  private var tools: some View {
    @Bindable var composing = composing
    return HStack(spacing: 2) {
      ObsKindDots(kind: $composing.draft.note.type, kinds: box?.types ?? [])
      Divider().frame(height: 22).padding(.horizontal, 6)
      if editing == nil { tool("text.quote", "Starters") { composing.picking = .starters } }
      tool("tag", "Tags") { composing.picking = .tags }
      SpeakButton { composing.draft.text = joined(composing.draft.text, $0) }
        .labelStyle(.iconOnly).foregroundStyle(Color.ink2).frame(width: 38, height: 38)
      more
      Spacer(minLength: 0)
      send
    }
    .disabled(busy)
  }

  private func tool(_ icon: String, _ name: String, _ act: @escaping () -> Void) -> some View {
    Button(action: act) {
      Image(systemName: icon).font(.body).foregroundStyle(Color.ink2).frame(width: 38, height: 38).contentShape(.rect)
    }
    .accessibilityLabel(name)
  }

  /// What is set less often: the context, and for a new one its assessment, competency and Also Save as Starter.
  private var more: some View {
    @Bindable var composing = composing
    return Menu {
      if editing?.isFromReflection != true {
        Picker("Context", selection: $composing.draft.note.context) {
          ForEach(box?.contexts ?? []) { Text($0.name).tag(Door.ObservationContext?.some($0.id)) }
          Text("No Context").tag(Door.ObservationContext?.none)
        }
        .pickerStyle(.menu)
      }
      if editing == nil {
        Button("Assessment…", systemImage: "doc.text") { composing.picking = .assessment }
        Button("Competency…", systemImage: "star") { composing.picking = .competency }
        Toggle("Also Save as Starter", systemImage: "text.badge.plus", isOn: $composing.keepsStarter)
      }
    } label: {
      Image(systemName: "ellipsis").font(.body).foregroundStyle(Color.ink2).frame(width: 38, height: 38)
        .contentShape(.rect)
    }
    .accessibilityLabel("More")
  }

  @ViewBuilder private var send: some View {
    if busy {
      ProgressView().frame(width: 38, height: 38).accessibilityLabel("Saving")
    } else {
      Button {
        Task { await (editing.map { save($0) } ?? add)() }
      } label: {
        Image(systemName: editing == nil ? "arrow.up" : "checkmark").font(.body.weight(.bold)).foregroundStyle(.white)
          .frame(width: 34, height: 34).background(Color.action.opacity(ready ? 1 : 0.35), in: .circle)
      }
      .disabled(!ready)
      .accessibilityLabel(editing == nil ? "Add" : "Save")
    }
  }

  // MARK: Doing

  private func save(_ note: Rules.PhoneFeedNote) -> () async -> Void {
    {
      guard let openClass = teacher.openClass else { return }
      busy = true
      defer { busy = false }
      let words = Door.NewStarter(
        text: draft.text, type: draft.note.type, context: draft.note.context, tagIds: draft.note.tagIds)
      let changed = try? await teacher.door.changeObservation(
        openClass, studentId: note.card.studentId, id: note.card.id, words: words)
      // Not saved, it stays open with its words.
      guard changed == .changed || changed == .noRoom else { return }
      composing.stopEditing()
      writing = false
    }
  }

  private func add() async {
    busy = true
    defer { busy = false }
    failure = nil
    guard let sent = try? await teacher.door.rules.phoneSent(draft, keepsStarter: composing.keepsStarter) else {
      return
    }
    // Some students may have theirs: what is left is for the others, and sending again saves only those.
    (composing.draft, composing.keepsStarter) = (sent.draft, sent.keepsStarter)
    if !sent.problem.isEmpty { failure = sent.problem }
    if !sent.toFlag.isEmpty { toFlag = sent.toFlag }
    guard sent.isDone else { return }
    added.toggle()
    teacher.unsent[writer] = nil
    writing = false
  }
}
