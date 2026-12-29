import SwiftUI
import TeacherKit

/// Over the student list beside Reporting: the last day its grades count (app/Sidebar.tsx, GradesTo).
struct GradesUntil: View {
  let classId: Door.ClassId
  let report: Double
  @Environment(Desk.self) private var desk
  @State private var shown: Rules.GradesUntil?

  private struct Asked: Equatable {
    let version: Int
    let classId: Door.ClassId
    let report: Double
  }

  var body: some View {
    Text(shown?.words ?? "")
      .font(.system(size: Look.textXs))
      .foregroundStyle(Look.text2)
      .help(shown?.tip ?? "")
      .accessibilityHidden(shown == nil)
      .task(id: Asked(version: desk.version, classId: classId, report: report)) {
        shown = (try? await desk.door.rules.readGradesUntil(classId, report: report)) ?? nil
      }
  }
}
