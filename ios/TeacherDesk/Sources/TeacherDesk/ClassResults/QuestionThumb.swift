import SwiftUI
import TeacherKit

/// A question's picture beside its words, small. The row's own name says there is one, and one that can't be shown is
/// left out (s/quiz-picture.ts, `thumb`).
struct QuestionThumb: View {
  let work: Rules.Work
  let id: Door.PictureId
  @Environment(Desk.self) private var desk
  @State private var image: NSImage?

  var body: some View {
    ZStack {
      if let image {
        Image(nsImage: image).resizable().scaledToFill()
          .frame(width: 40, height: 28)
          .clipShape(.rect(cornerRadius: Look.radiusXs))
      }
    }
    .accessibilityHidden(true)
    .task(id: id) { image = await QuizPicture.read(id, work.classId, work.assessmentId, desk.door) }
  }
}
