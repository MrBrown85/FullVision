import FullVisionKit
import SwiftUI

/// What the Observe composer holds: a new observation, or a saved one being changed, and who asked for the keyboard.
/// Faces, Write Your Own… and a student's + Observe put a student in it.
@MainActor @Observable
final class ObsComposing {
  var draft = ObsDraft()
  /// A saved observation in the composer for Edit; nil while it holds a new one.
  private(set) var editing: ObsCard?
  /// Something outside the words asks for the keyboard; the words let go of it once they have it.
  var calling = false
  /// The keyboard is on the words.
  var writing = false
  /// The list on screen over the feed.
  var picking: ObsPicking?
  /// Sweep is over the feed, so there is no box to write in.
  var sweeping = false
  /// The new one, set aside while a saved one is edited.
  private var aside: ObsDraft?

  /// The card is open: writing, choosing from a list, or holding something. Otherwise the box by the tabs is there.
  var open: Bool { writing || calling || picking != nil || editing != nil || !draft.isEmpty }

  func write() { calling = true }

  func write(for sid: String) {
    if editing == nil, !draft.students.contains(sid) { draft.students.append(sid) }
    calling = true
  }

  func edit(_ card: ObsCard) {
    if editing == nil { aside = draft }
    editing = card
    draft = ObsDraft(
      students: [card.sid], text: card.text, sentiment: card.sentiment, context: card.contextKey,
      tags: card.tags.map(\.key))
    calling = true
  }

  func stopEditing() {
    draft = aside ?? ObsDraft()
    (aside, editing) = (nil, nil)
  }
}

/// The box at rest, What did you notice?: the tab bar's accessory, as Apple's own apps put a screen's main action. It
/// sits just above the tabs, and moves in beside the one on screen when they shrink to it (Colin, Dec 25 2026;
/// docs/decisions/2026-12-25-observe-box-by-the-tabs.md). A tap opens the card.
struct ObsBoxByTabs: ViewModifier {
  let composing: ObsComposing
  /// Observe is the tab on screen.
  let shown: Bool

  func body(content: Content) -> some View {
    if #available(iOS 26.1, *) {
      content.tabViewBottomAccessory(isEnabled: shown && !composing.open && !composing.sweeping) {
        ObsBox(composing: composing)
      }
    } else {
      content
    }
  }
}

private struct ObsBox: View {
  let composing: ObsComposing

  var body: some View {
    Button {
      composing.write()
    } label: {
      Text("What did you notice?").foregroundStyle(Color.ink2).lineLimit(1)
        .padding(.horizontal, 18)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}

/// Where an observation is written, as a text is (docs/decisions/2026-12-20-iphone-observe-composer.md): a
/// card on the keyboard with who it is about and what is set above the words, and the kind, Starters, Tags, Speak, ⋯
/// and send below them (teacher-mobile/tab-observe.ts, presentNewObsSheet and presentEditObsSheet).
struct ObsComposer: View {
  let composing: ObsComposing
  let roster: [ObsStudent]
  let kinds: [Choice]
  /// Delete, for a saved observation in the composer: the feed asks first.
  let delete: (ObsCard) -> Void
  @Environment(Teacher.self) private var teacher
  @FocusState private var writing: Bool
  @State private var options = ObsOptions()
  @State private var toFlag: [ObsStudent]?
  @State private var added = false
  @State private var busy = false
  @State private var failure: String?

  private var draft: ObsDraft { composing.draft }
  private var editing: ObsCard? { composing.editing }
  private var ready: Bool {
    !draft.students.isEmpty && !draft.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !busy
  }

  var body: some View {
    @Bindable var composing = composing
    // Always there, though empty at rest: it keeps the unsent words, and shows what a save opens.
    VStack(spacing: 0) {
      if composing.open {
        card.padding(.horizontal, 12).padding(.vertical, 8).transition(.opacity)
      } else if #unavailable(iOS 26.1) {
        ObsBox(composing: composing).frame(height: 48).glassEffect(.regular.interactive(), in: .capsule)
          .padding(.horizontal, 16).padding(.vertical, 8)
      }
    }
    .animation(.snappy(duration: 0.25), value: composing.open)
    .onChange(of: writing) { composing.writing = writing }
    .task(id: teacher.classID) { await load() }
    .onDisappear {
      composing.writing = false
      if editing == nil { keep(draft.text) }
    }
    .sensoryFeedback(.success, trigger: added)
    .sheet(item: $composing.picking) {
      ObsPickSheet(picking: $0, draft: $composing.draft, roster: roster, options: options)
    }
    .sheet(isPresented: .presence($toFlag)) {
      NavigationStack { FlagOffer(students: toFlag ?? []) { toFlag = nil } }
    }
  }

  // MARK: The card

  private var card: some View {
    @Bindable var composing = composing
    return VStack(alignment: .leading, spacing: 10) {
      if let editing { editingLine(editing) }
      ObsWho(
        students: roster.filter { draft.students.contains($0.id) }, fixed: editing != nil,
        remove: { id in composing.draft.students.removeAll { $0 == id } }, add: { composing.picking = .students })
      ObsSet(
        draft: $composing.draft, options: options, kinds: kinds, fromReflection: editing?.fromReflection == true)
      TextField("What did you notice?", text: $composing.draft.text, axis: .vertical)
        .lineLimit(1...7).font(.body).focused($writing).accessibilityLabel("Observation")
        .frame(minHeight: 24)
        .task(id: composing.calling) {
          guard composing.calling else { return }
          // Both at once: with neither, the card would close before the keyboard came.
          (writing, composing.writing) = (true, true)
          composing.calling = false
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

  private func editingLine(_ card: ObsCard) -> some View {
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
      if let note = card.quotedNote { Text(note).font(.footnote).foregroundStyle(Color.ink) }
    }
  }

  /// The four kinds as dots, then what is added from a list, then send: a comment box's row.
  private var tools: some View {
    @Bindable var composing = composing
    return HStack(spacing: 2) {
      ObsKindDots(kind: $composing.draft.sentiment, kinds: kinds)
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
      if editing?.fromReflection != true {
        Picker("Context", selection: $composing.draft.context) {
          ForEach(options.contexts) { Text($0.title).tag(String?.some($0.id)) }
          Text("No Context").tag(String?.none)
        }
        .pickerStyle(.menu)
      }
      if editing == nil {
        Button("Assessment…", systemImage: "doc.text") { composing.picking = .assessment }
        Button("Competency…", systemImage: "star") { composing.picking = .competency }
        Toggle("Also Save as Starter", systemImage: "text.badge.plus", isOn: $composing.draft.saveStarter)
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

  private func load() async {
    guard let cid = teacher.classID else { return }
    if composing.draft.text.isEmpty, editing == nil {
      composing.draft.text = await teacher.engine.read(String.self, "globalThis.obsUnsent || ''") ?? ""
    }
    options = await teacher.engine.options(cid) ?? options
  }

  /// Unsent words are kept in the engine, so signing out drops them with everything else.
  private func keep(_ text: String) {
    let engine = teacher.engine
    Task { _ = try? await engine?.call("globalThis.obsUnsent = \(quote(text))") }
  }

  private func save(_ card: ObsCard) -> () async -> Void {
    {
      busy = true
      await teacher.editObservation(
        card, ObsChanges(text: draft.text, sentiment: draft.sentiment, context: draft.context, dims: draft.tags))
      busy = false
      composing.stopEditing()
      writing = false
    }
  }

  private func add() async {
    guard let cid = teacher.classID else { return }
    busy = true
    defer { busy = false }
    let read = await teacher.engine.shorthand(draft, in: cid)
    guard !read.text.isEmpty, !read.students.isEmpty else { return }
    failure = nil
    let saved = await teacher.saveObservation(read)
    guard saved.complete else {
      // Some students may have theirs: sending again saves only the others, and the words stay. The phone page says
      // something only when the phone is full.
      var left = read
      left.students.removeAll { id in saved.saved.contains { $0.sid == id } }
      if let starter = saved.starter { (left.starter, left.saveStarter) = (starter, false) }
      composing.draft = left
      failure = saved.thrown ? nil : saved.problem
      return
    }
    added = true
    keep("")
    composing.draft = ObsDraft()
    writing = false
    let unflagged = roster.filter { read.students.contains($0.id) && !$0.flagged }
    if read.sentiment == "concern", !unflagged.isEmpty { toFlag = unflagged }
  }
}
