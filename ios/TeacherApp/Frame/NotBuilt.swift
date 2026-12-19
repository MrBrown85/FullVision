import FullVisionKit
import SwiftUI

/// What stands where a stage's screen will be. Gone once Stages 2 to 6 are in.
struct NotBuilt: View {
  @Environment(Teacher.self) private var teacher
  let name: String
  let stage: Int

  var body: some View {
    Screen {
      VStack(spacing: 8) {
        Text(name).font(.title2.bold()).foregroundStyle(Color.ink)
        Text("\(name) for \(teacher.className) is built in Stage \(stage) of the teacher app.")
          .foregroundStyle(Color.ink)
      }
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity)
      .padding(.top, 48)
    }
  }
}
