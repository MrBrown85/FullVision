import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Recently Deleted: what was deleted in the last 30 days, newest first, with Restore and
/// Delete Forever.
struct DeletedWork: View {
  let classId: Door.ClassId
  @Environment(Desk.self) private var desk
  @Environment(\.shutsBox) private var dismiss
  @State private var lines: [Line] = []
  /// Said in place of the rows.
  @State private var says = Labels.loading
  @State private var asked: MenuQuestion?

  /// An assessment or a rubric in the list.
  private enum Line {
    case work(Door.DeletedWork)
    case rubric(Door.DeletedRubric)

    var id: String {
      switch self {
      case .work(let work): work.id.rawValue
      case .rubric(let rubric): rubric.id.rawValue
      }
    }
    var title: String {
      switch self {
      case .work(let work): work.title
      case .rubric(let rubric): rubric.title
      }
    }
    var about: String {
      switch self {
      case .work(let work): "Deleted \(work.day) · \(work.left)"
      case .rubric(let rubric): "\(Labels.rubric) · Deleted \(rubric.day) · \(rubric.left)"
      }
    }
    var deletedAt: String {
      switch self {
      case .work(let work): work.deletedAt
      case .rubric(let rubric): rubric.deletedAt
      }
    }
    /// Not a rubric that an assessment in the list needs.
    var canGoForever: Bool { if case .rubric(let rubric) = self { !rubric.isNeeded } else { true } }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Text(Labels.recentlyDeleted).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      if lines.isEmpty { Text(says).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true) }
      ScrollView {
        VStack(spacing: Look.space2) {
          ForEach(lines, id: \.id) { line in
            HStack {
              VStack(alignment: .leading, spacing: 2) {
                Text(line.title).bold()
                Text(line.about).font(.callout).foregroundStyle(Look.text2)
              }
              Spacer(minLength: Look.space3)
              if line.canGoForever {
                Button(Labels.deleteForever, role: .destructive) { ask(line) }
                  .buttonStyle(.bare)
                  .font(.system(size: Look.textSm, weight: .semibold))
                  .foregroundStyle(Look.danger)
                  .accessibilityLabel("\(Labels.deleteForever): \(line.title)")
              }
              Button(Labels.restore) { restore(line) }.buttonStyle(.tinted)
                .accessibilityLabel("\(Labels.restore) \(line.title)")
            }
          }
        }
      }
      .frame(maxHeight: .infinity)
      Button(Labels.doneButton) { dismiss() }
        .keyboardShortcut(.defaultAction)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .padding(Look.space5)
    .frame(width: 520, height: 420)
    .onExitCommand { dismiss() }
    .modifier(AsksFirst(asked: $asked))
    .task { await read() }
  }

  /// Newest first. Again after each change: what else can go for good may have changed with it.
  private func read() async {
    guard let work = try? await desk.door.readDeleted(classId),
      let rubrics = try? await desk.door.readDeletedRubrics(classId)
    else {
      (lines, says) = ([], Labels.deletedOffline)
      return
    }
    lines = (work.map(Line.work) + rubrics.map(Line.rubric)).sorted { $0.deletedAt > $1.deletedAt }
    says = Labels.nothingDeleted
  }

  private func ask(_ line: Line) {
    Task {
      let rules = desk.door.rules
      let asks =
        switch line {
        case .work(let work): try? await rules.askForever(work)
        case .rubric(let rubric): try? await rules.askRubricForever(rubric)
        }
      guard let question = asks else { return }
      asked = MenuQuestion(
        question: MenuQuestion.Words(
          title: question.title, message: question.message, yes: question.yes, isDanger: question.isDanger)
      ) {
        await change(line) { door in
          switch line {
          case .work(let work): try await door.deleteForever(classId, work: work)
          case .rubric(let rubric): try await door.deleteRubricForever(classId, rubric: rubric)
          }
        }
      }
    }
  }

  private func restore(_ line: Line) {
    Task {
      await change(line) { door in
        switch line {
        case .work(let work): _ = try await door.restoreDeleted(classId, id: work.id)
        case .rubric(let rubric): _ = try await door.restoreRubric(classId, id: rubric.id)
        }
      }
    }
  }

  private func change(_ line: Line, _ go: (Door) async throws -> Void) async {
    lines.removeAll { $0.id == line.id }
    try? await go(desk.door)
    await read()
  }
}
