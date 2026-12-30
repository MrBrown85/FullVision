import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

extension MenuQuestion {
  init(grader question: Rules.GraderQuestion, yes: @escaping @MainActor () async -> Void) {
    self.init(
      question: Words(
        title: question.title, message: question.message, yes: question.yes, isDanger: question.isDanger), yes: yes)
  }
}

/// Taking one student of a group apart, on the whole piece or on one row, and back (features/grader/web/useSeparating.ts).
extension Grader {
  func cell(of student: Door.StudentId) -> Door.Cell {
    Door.Cell(classId: place.classId, studentId: student, assessmentId: place.assessmentId)
  }

  /// `opens`: their own page, to change what they have. The group stays open otherwise.
  func separate(_ student: Door.StudentId, opens: Bool) {
    leave()
    change { [self] in
      _ = try? await rules.separated(cell(of: student))
      if opens { await open(on: student) } else { await load(place) }
    }
  }

  func separate(_ student: Door.StudentId, on row: Door.RowId) {
    act(cell(of: student)) { try await $0.rowSeparated($1, rowId: row) }
  }

  /// Back to Group Grade. It asks first where it replaces anything.
  func rejoin(_ student: Door.StudentId) {
    leave()
    let cell = cell(of: student)
    inTurn { [self] in ask((try? await rules.backQuestion(cell)) ?? nil, cell) { try await $0.rejoined($1) } }
  }

  func rejoin(_ student: Door.StudentId, on row: Door.RowId) {
    leave()
    let cell = cell(of: student)
    inTurn { [self] in
      let question = try? await rules.rowBackQuestion(cell, rowId: row, title: shown.bar.title)
      ask(question ?? nil, cell) { try await $0.rowRejoined($1, rowId: row) }
    }
  }

  private func ask(
    _ question: Rules.GraderQuestion?, _ cell: Door.Cell,
    _ rule: @escaping (Rules, Door.Cell) async throws -> Rules.GraderTold?
  ) {
    guard let question else { return act(cell, rule) }
    asked = MenuQuestion(grader: question) { [self] in act(cell, rule) }
  }
}

/// Students in This Group: each one's own status and grade, and who is graded separately
/// (features/grader/web/GroupMembers.tsx).
struct GroupMembers: View {
  let group: Rules.GraderGroup
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(group.title).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
        if !group.hint.isEmpty {
          Text(group.hint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            .fixedSize(horizontal: false, vertical: true)
        }
      }
      ForEach(group.members, id: \.studentId) { member in
        if member.studentId != group.members.first?.studentId { Divider() }
        MemberRow(member: member, grader: grader, focus: focus)
      }
      if !group.changeOne.isEmpty {
        HouseMenu(Labels.changeOne) {
          ForEach(group.members.filter { group.changeOne.contains($0.studentId) }, id: \.studentId) { member in
            Button(member.name) { grader.separate(member.studentId, opens: true) }
          }
        }
        .fixedSize()
      }
    }
    .modifier(OnCard())
    .accessibilityElement(children: .contain)
    .accessibilityLabel(group.title)
  }
}

private struct MemberRow: View {
  let member: Rules.GroupMember
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      // On a narrow rubric the statuses go under the name.
      ViewThatFits(in: .horizontal) {
        HStack(spacing: Look.space3) {
          who
          statuses
          own
        }
        VStack(alignment: .leading, spacing: Look.space1) {
          HStack(spacing: Look.space3) {
            who
            own
          }
          statuses
        }
      }
      ForEach(member.changes, id: \.self) {
        Text($0).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      if let line = member.line {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(line.label).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
            .accessibilityHidden(true)
          CommentBox(
            grader: grader, focus: focus, box: .only(member.studentId), placeholder: line.placeholder,
            spoken: line.spoken)
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(member.name)
  }

  @ViewBuilder private var who: some View {
    name.frame(minWidth: 96, maxWidth: .infinity, alignment: .leading)
    stands.font(.system(size: Look.textSm)).lineLimit(1).fixedSize()
  }

  private var statuses: some View {
    QuietBar(name: member.statusName) {
      ForEach(Self.statuses, id: \.0) { status, label in
        QuietButton(name: label, isOn: member.status == status) {
          grader.pick(status, for: grader.cell(of: member.studentId))
        }
      }
    }
    .fixedSize()
  }

  private static let statuses: [(Door.Status, String)] = [
    (.missing, Labels.missing), (.excused, Labels.excused), (.late, Labels.late),
  ]

  @ViewBuilder private var name: some View {
    if member.isSeparate {
      Button(member.name) { grader.go(to: member.studentId) }
        .buttonStyle(.blueWords)
        .font(.system(size: Look.textBase, weight: .semibold))
    } else {
      Text(member.name).font(.system(size: Look.textBase)).lineLimit(1).help(member.name)
    }
  }

  private var stands: some View {
    HStack(spacing: Look.space1) {
      if member.isSeparate { Text(Labels.gradedSeparately).foregroundStyle(Look.text2) }
      if !member.same.isEmpty { Text(member.same).foregroundStyle(Look.text2) }
      if let grade = member.grade { Text(grade.words).fontWeight(.semibold).foregroundStyle(grade.colour) }
    }
  }

  @ViewBuilder private var own: some View {
    if member.isSeparate {
      Button(Labels.backToGroup) { grader.rejoin(member.studentId) }.fixedSize()
    } else {
      MoreMenu(name: member.name) {
        Button(Labels.separately) { grader.separate(member.studentId, opens: false) }
      }
    }
  }
}

/// ⋯ on a part of the page, named for it.
struct MoreMenu<Lines: View>: View {
  let name: String
  @ViewBuilder let lines: () -> Lines

  var body: some View {
    HouseMenu(content: lines) { Text(Image(systemName: "ellipsis")) }
      .menuKind(.quiet)
      .menuIndicator(.hidden)
      .fixedSize()
      .help(Labels.more)
      .accessibilityLabel("\(Labels.more): \(name)")
  }
}

/// Over the cards of a student graded separately.
struct SeparateFrom: View {
  let words: String
  let grader: Grader

  var body: some View {
    HStack(spacing: Look.space3) {
      Text(words).font(.system(size: Look.textBase, weight: .semibold))
      Spacer(minLength: 0)
      Button(Labels.backToGroup) { [student = grader.shown.cell.studentId] in grader.rejoin(student) }
    }
  }
}
