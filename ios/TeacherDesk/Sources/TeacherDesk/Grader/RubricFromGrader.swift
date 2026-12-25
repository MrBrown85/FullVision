import SwiftUI
import TeacherKit

extension Grader {
  /// Opens the rubric's editor over the Grader, to change its kept comments, once what is typed is saved
  /// (app/GraderOver.tsx).
  func editRubric() {
    let cell = shown.cell
    leave()
    inTurn { [self] in
      guard let id = try? await desk.door.readRubricId(cell.classId, assessmentId: cell.assessmentId),
        (try? await rules.rubricWindowOpened(cell.classId, id: id)) != nil
      else { return }
      let talking = Talking(desk)
      talking.tell = { [weak self] in self?.printed($0) }
      editingRubric = talking
    }
  }
}

/// The rubric's editor, asking what the Rubric Bank asks as it saves.
struct RubricFromGrader: View {
  let talking: Talking

  var body: some View {
    RubricWindowSheet { await talking.follow { try await $0.bankSaved() } == "saved" }.talks(talking)
  }
}
