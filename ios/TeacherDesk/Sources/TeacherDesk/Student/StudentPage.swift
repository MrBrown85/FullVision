import SwiftUI
import TeacherKit

struct StudentPage: View {
  let desk: Desk
  let classId: Door.ClassId
  let studentId: Door.StudentId
  @State private var student: Door.Student?

  var body: some View {
    let name = student?.name ?? ""
    let asks = [
      URLQueryItem(name: "id", value: studentId.rawValue), URLQueryItem(name: "course", value: classId.rawValue),
    ]
    NotBuilt(name: name, url: Today.at("/student", asks))
      .navigationTitle("FullVision — \(name)")
      .task(id: [studentId.rawValue, "\(desk.version)"]) {
        student = try? await desk.door.readRoster(classId).first { $0.id == studentId }
      }
  }
}
