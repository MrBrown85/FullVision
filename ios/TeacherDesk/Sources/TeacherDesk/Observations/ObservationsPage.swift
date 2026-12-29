import SwiftUI
import TeacherKit

/// One visit to a class's Observations. The model goes with it, and every private note it was showing.
struct ObservationsPage: View {
  private let desk: Desk
  @State private var model: ObservationsModel

  init(desk: Desk, classId: Door.ClassId) {
    self.desk = desk
    _model = State(initialValue: ObservationsModel(desk, classId))
  }

  var body: some View {
    ObservationsFeed(model: model).focusedSceneValue(model).onAppear { desk.beside.observations = model }
  }
}
