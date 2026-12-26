import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// One student's copy of a note, open to change. Nothing is saved until Save (features/observations/model/edit.ts).
@MainActor @Observable
final class NoteEdit: Identifiable {
  let copy: NoteCopy
  let choices: Rules.EditChoices
  /// What it is being changed to.
  var now: Door.NewStarter
  /// The note as it now is. Its follow-ups can change under the edit.
  private(set) var open: Rules.OpenNote
  /// The teacher has asked for a private note's words.
  private(set) var isShown: Bool
  private(set) var problem = ""
  private(set) var isDone = false
  /// Goes up to give the words the keyboard.
  private(set) var turns = 0
  var following: FollowingUp?
  private let was: Door.NewStarter
  private let classId: Door.ClassId
  private let desk: Desk

  static func open(_ copy: NoteCopy, isShown: Bool, _ classId: Door.ClassId, _ desk: Desk) async -> NoteEdit? {
    let rules = desk.door.rules
    guard let open = try? await rules.readOpen(copy, isShown: isShown, classId),
      let choices = try? await rules.readEditChoices(classId)
    else { return nil }
    return NoteEdit(copy, open, choices, isShown, classId, desk)
  }

  private init(
    _ copy: NoteCopy, _ open: Rules.OpenNote, _ choices: Rules.EditChoices, _ isShown: Bool, _ classId: Door.ClassId,
    _ desk: Desk
  ) {
    let note = open.note
    was = Door.NewStarter(text: note.text, type: note.type, context: note.context, tagIds: note.tags.map(\.id))
    (self.copy, self.open, self.choices, self.isShown) = (copy, open, choices, isShown)
    (self.classId, self.desk, now) = (classId, desk, was)
  }

  /// It closes once the note is gone, as when it is deleted on another device.
  func read() async {
    do {
      guard let next = try await desk.door.rules.readOpen(copy, isShown: isShown, classId) else { return isDone = true }
      open = next
    } catch {}
  }

  func show() {
    isShown = true
    Task { await read() }
  }

  func save() {
    guard !now.text.allSatisfy(\.isWhitespace) else { return turns += 1 }
    guard now != was else { return isDone = true }
    Task {
      guard
        let changed = try? await desk.door.changeObservation(
          classId, studentId: copy.studentId, id: copy.id, words: now)
      else { return }  // the words stay in it
      if changed == .noRoom {
        problem = (try? await desk.door.rules.refusedWords(.noRoom)) ?? ""
      } else {
        isDone = true
      }
    }
  }

  func makeTag(_ name: String) {
    Task {
      guard let id = try? await desk.door.addTag(classId, name: name) else { return }
      if !now.tagIds.contains(id) { now.tagIds.append(id) }
      made = (try? await desk.door.readTags(classId).flatMap(\.tags).filter { $0.id == id }) ?? made
    }
  }
  /// The tag just made, which is not among the choices yet.
  private(set) var made: [Door.Tag] = []

  func followUp(_ id: Door.FollowUpId?) {
    Task { following = await FollowingUp.open(copy, id, isShown: isShown, classId, desk) }
  }
}

extension Rules {
  func readOpen(_ copy: NoteCopy, isShown: Bool, _ classId: Door.ClassId) async throws -> OpenNote? {
    let keys = isShown ? try await keysNow([copy.key]) : []
    return try await readNote(classId, studentId: copy.studentId, id: copy.id, uncovered: keys)
  }
}

/// The edit window (web/EditObservation.tsx).
struct EditNote: View {
  @Bindable var edit: NoteEdit
  let acts: NoteActs
  @Environment(Desk.self) private var desk
  @Environment(\.shutsBox) private var dismiss

  private var card: Rules.NoteCard { edit.open.card }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        TypeChips(types: edit.choices.types, chosen: edit.now.type) { edit.now.type = $0 }
        Spacer(minLength: Look.space3)
        Text(edit.open.when).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      Text(
        "\(Text(card.name).font(.system(size: Look.textLg, weight: .bold)).foregroundStyle(Look.text)) \(card.others)"
      )
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      if let notice = edit.open.notice, let lead = notice.first {
        Text("\(Text(lead).bold()) \(notice.dropFirst().joined(separator: " "))")
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.noticeText)
          .padding(.horizontal, Look.space3)
          .padding(.vertical, Look.space2)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(Look.noticeBg, in: .rect(cornerRadius: Look.radiusSm))
      }
      words
      Wrapping(across: 6, down: 6) {
        TagsPicked(
          groups: edit.choices.tags, own: edit.open.note.tags + edit.made, chosen: edit.now.tagIds,
          toggle: { edit.now.tagIds.toggle($0) }, make: edit.makeTag)
        if edit.open.note.isFromReflection {
          Parting()
          Text(Labels.fromReflection).font(.system(size: Look.textSm)).frame(height: 26)
        } else {
          Parting()
          ContextPicker(contexts: edit.choices.contexts, chosen: edit.now.context) { edit.now.context = $0 }
        }
      }
      if !edit.problem.isEmpty {
        Text(edit.problem).font(.system(size: Look.textSm)).foregroundStyle(Look.danger).spoken(edit.problem)
      }
      Divider()
      FollowUpsPanel(shown: card.followUps, isCovered: card.isCovered) { edit.followUp($0) }
      foot
    }
    .padding(.horizontal, 18)
    .padding(.vertical, Look.space4)
    .frame(width: 680)
    .foregroundStyle(Look.text)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("\(Labels.editFor) \(card.name)")
    .task(id: desk.version) { await edit.read() }
    .onChange(of: edit.isDone) { if edit.isDone { dismiss() } }
    .box(item: $edit.following) { one in FollowUpBox(one: one) { acts.saved(one, $0) } }
    .modifier(AsksToDelete(acts: acts, isInWindow: true))
  }

  @ViewBuilder private var words: some View {
    if card.isCovered {
      HStack(spacing: Look.space2) {
        Text(Shared.hidden).foregroundStyle(Look.text3)
        ShowWords(name: card.name, isCovered: true) { edit.show() }
      }
      .font(.system(size: Look.textMd))
    } else {
      WordsField(
        text: $edit.now.text, name: Labels.text, least: 104, turns: edit.turns, done: edit.save, cancel: { dismiss() }
      )
      .modifier(WordsEdge(isEmpty: false, asks: ""))
    }
  }

  private var foot: some View {
    HStack(spacing: Look.space2) {
      Button(Labels.delete, systemImage: "trash", role: .destructive) {
        acts.remove(edit.copy, followUps: card.followUps.list.count)
      }
      .buttonStyle(.bare)
      .foregroundStyle(Look.danger)
      Text(Labels.editKeys).font(.system(size: Look.textXs)).foregroundStyle(Look.text3)
        .padding(.leading, Look.space2)
      Spacer(minLength: 0)
      Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      Button(Labels.save) { edit.save() }.keyboardShortcut(.defaultAction)
    }
    .padding(.top, Look.space1)
  }
}

/// Shows a private note's words, or hides them.
struct ShowWords: View {
  let name: String
  let isCovered: Bool
  let press: () -> Void

  var body: some View {
    let does = isCovered ? Shared.show : Shared.hide
    Button(does, action: press)
      .buttonStyle(.bare)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.link)
      .accessibilityLabel("\(does) Note About \(name)")
  }
}
