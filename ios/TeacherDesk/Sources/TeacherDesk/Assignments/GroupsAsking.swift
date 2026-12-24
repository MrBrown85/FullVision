import SwiftUI
import TeacherKit

private typealias Labels = Rules.WorkGroupsLabels

/// The groups students made on a piece of work, to answer one by one or all at once
/// (features/work-groups/web/GroupsAsking.tsx). It closes with the last.
struct GroupsAsking: View {
  let classId: Door.ClassId
  let assessmentId: Door.AssessmentId
  /// Opens Change Groups on one of them.
  let change: (String) -> Void
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var shown: Rules.AskingShown?
  /// The one that had changed as it was answered.
  @State private var changed: String?
  @State private var isBusy = false

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if let shown, !shown.groups.isEmpty {
        Text(shown.title).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(shown.about).foregroundStyle(Look.text2)
        ScrollView { VStack(spacing: Look.space2) { ForEach(shown.groups, id: \.group.team, content: group) } }
        HStack {
          Spacer()
          Button(Labels.later) { dismiss() }.keyboardShortcut(.cancelAction)
          Button(shown.okAll, systemImage: "checkmark") {
            answer(nil) { [classId, assessmentId] in try await $0.everyGroupOked(classId, assessmentId: assessmentId) }
          }
          .buttonStyle(.borderedProminent)
          .disabled(isBusy)
        }
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .padding(Look.space5)
    .frame(width: 820, height: 480)
    .task { await read(marking: nil) }
  }

  private func group(_ one: Rules.AskingGroup) -> some View {
    HStack(spacing: Look.space3) {
      VStack(alignment: .leading, spacing: Look.space1) {
        Wrapping(across: Look.space3, down: Look.space1) {
          ForEach(one.members) { StudentName(student: $0) }
        }
        Text(one.note).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        if one.group.team == changed {
          Text(Labels.changed).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.noticeText)
            .spoken(Labels.changed)
        }
      }
      Spacer(minLength: 0)
      Button(Labels.sayNo, systemImage: "xmark") { answer(one, .no) }
      Button(Labels.change, systemImage: "pencil") { change(one.group.team) }
      Button(Labels.ok, systemImage: "checkmark") { answer(one, .ok) }.buttonStyle(.borderedProminent)
    }
    .disabled(isBusy)
    .padding(Look.space3)
    .background { RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface).strokeBorder(Look.border) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(one.members.map(\.name).joined(separator: ", "))
  }

  private func answer(_ one: Rules.AskingGroup, _ answer: Rules.GroupAnswer) {
    self.answer(one.group.team) { [classId, assessmentId] in
      try await $0.groupAnswered(classId, assessmentId: assessmentId, group: one.group, answer: answer)
    }
  }

  private func answer(_ team: String?, _ send: @escaping (Rules) async throws -> Rules.GroupAnswered) {
    guard !isBusy else { return }
    isBusy = true
    Task {
      let said = try? await send(desk.door.rules)
      await read(marking: said == .changed ? team : nil)
      isBusy = false
    }
  }

  private func read(marking team: String?) async {
    guard let now = try? await desk.door.rules.findAsking(classId, assessmentId: assessmentId) else { return dismiss() }
    (shown, changed) = (now, team)
    if now.groups.isEmpty { dismiss() }
  }
}

/// A student's initials on their colour, and their name.
private struct StudentName: View {
  let student: Door.Student

  var body: some View {
    HStack(spacing: Look.space1) {
      Text(student.initials).font(.system(size: 9, weight: .bold)).foregroundStyle(Look.onMark)
        .frame(width: 22, height: 22)
        .background(Look.given(student.colour).map { Color(nsColor: $0) } ?? Look.text2, in: .circle)
        .accessibilityHidden(true)
      Text(student.name).fontWeight(.semibold)
    }
  }
}
