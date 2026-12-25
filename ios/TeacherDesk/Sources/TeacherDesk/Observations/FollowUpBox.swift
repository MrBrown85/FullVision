import Observation
import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// One follow-up being written, or changed, and the note it is under.
@MainActor @Observable
final class FollowingUp: Identifiable {
  let copy: NoteCopy
  /// Nil for a new one.
  let followUpId: Door.FollowUpId?
  let open: Rules.OpenNote
  let kinds: [Rules.FollowUpNamed]
  /// The note's first line. '' while its words wait for Show.
  let line: String
  var now: Door.FollowUpWords
  /// As it was when the box opened. Nil for a new one.
  private let was: Door.FollowUpWords?
  private(set) var isDone = false
  private let classId: Door.ClassId
  private let desk: Desk

  static func open(
    _ copy: NoteCopy, _ id: Door.FollowUpId?, isShown: Bool, _ classId: Door.ClassId, _ desk: Desk
  ) async -> FollowingUp? {
    let rules = desk.door.rules
    guard let open = try? await rules.readOpen(copy, isShown: isShown, classId),
      let choices = try? await rules.readEditChoices(classId), let line = try? await rules.firstLine(open.card.text)
    else { return nil }
    return FollowingUp(copy, id, open, choices.followUps, line, classId, desk)
  }

  private init(
    _ copy: NoteCopy, _ id: Door.FollowUpId?, _ open: Rules.OpenNote, _ kinds: [Rules.FollowUpNamed],
    _ line: String, _ classId: Door.ClassId, _ desk: Desk
  ) {
    let last = open.note.followUps.first { $0.id == id }
    (self.copy, followUpId, self.open, self.kinds, self.line) = (copy, id, open, kinds, line)
    (self.classId, self.desk) = (classId, desk)
    now = Door.FollowUpWords(kind: last?.kind, text: last?.text ?? "")
    was = last.map { Door.FollowUpWords(kind: $0.kind, text: $0.text) }
  }

  var canSave: Bool { now.kind != nil || !now.text.allSatisfy(\.isWhitespace) }

  func save(_ told: @escaping (Door.FollowUpKind?) -> Void) {
    guard canSave, !isDone else { return }
    // Saved unchanged, it only closes: a newer one may have come from another device.
    if now == was { return isDone = true }
    Task {
      let isSaved = try? await desk.door.saveFollowUp(classId, observationId: copy.id, id: followUpId, words: now)
      guard isSaved == true else { return }
      told(now.kind)
      isDone = true
    }
  }

  /// For good: there is no Undo.
  func delete() {
    guard let followUpId else { return }
    Task {
      _ = try? await desk.door.deleteFollowUp(classId, observationId: copy.id, id: followUpId)
      isDone = true
    }
  }
}

/// One follow-up, over the page or the edit window (web/FollowUpBox.tsx).
struct FollowUpBox: View {
  @Bindable var one: FollowingUp
  /// It was saved, with this choice.
  let saved: (Door.FollowUpKind?) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var isAsking = false
  /// Goes up to give the words the keyboard.
  @State private var turns = 0
  @FocusState private var isOnFirst: Bool

  private var isNew: Bool { one.followUpId == nil }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(isNew ? Labels.followUp : Labels.editFollowUp)
        .font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      about
      HStack(spacing: 6) {
        ForEach(one.kinds) { kind in
          Toggle(
            kind.name,
            isOn: Binding {
              one.now.kind == kind.id
            } set: {
              one.now.kind = $0 ? kind.id : nil
              turns += 1
            }
          )
          .toggleStyle(.housePress)
          .tint(kind.id == .resolved ? Look.score3 : Look.activeFill)
          .focused($isOnFirst, equals: kind.id == one.kinds.first?.id)
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.whatHappened)
      WordsField(
        text: $one.now.text, name: Labels.followUp, isFirst: !isNew, turns: turns, done: { one.save(saved) },
        cancel: { dismiss() }
      )
      .modifier(WordsEdge(isEmpty: one.now.text.isEmpty, asks: Labels.whatHappened))
      foot
    }
    .padding(Look.space4)
    .frame(width: 520)
    .foregroundStyle(Look.text)
    .onAppear { isOnFirst = isNew }
    .onChange(of: one.isDone) { if one.isDone { dismiss() } }
    .alert(Labels.deleteFollowUp, isPresented: $isAsking) {
      Button(Labels.delete, role: .destructive) { one.delete() }
      Button(Shared.cancel, role: .cancel) {}
    } message: {
      Text(Labels.deleteFollowUpWhy)
    }
  }

  /// The note it is under: who, what type, which day, and its first line.
  private var about: some View {
    let card = one.open.card
    let type = card.typeName.isEmpty ? "Observation" : card.typeName
    return VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: Look.space2) {
        Text("\(Text(card.name).fontWeight(.semibold).foregroundStyle(Look.text)) · \(type) · \(one.open.day)")
        if !card.privacy.isEmpty { Label(card.privacy, systemImage: "lock").font(.system(size: Look.textXs)) }
      }
      Text(card.isCovered ? Shared.hidden : one.line).foregroundStyle(card.isCovered ? Look.text3 : Look.text)
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, 10)
    .padding(.vertical, Look.space2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusXs))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.border) }
  }

  private var foot: some View {
    HStack(spacing: Look.space2) {
      if !isNew {
        Button(Labels.delete, systemImage: "trash", role: .destructive) { isAsking = true }
          .buttonStyle(.bare)
          .foregroundStyle(Look.danger)
      }
      Text(Labels.followUpKeys).font(.system(size: Look.textXs)).foregroundStyle(Look.text3)
      Spacer(minLength: 0)
      Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      Button(Labels.save) { one.save(saved) }.keyboardShortcut(.defaultAction).disabled(!one.canSave)
    }
  }
}
