import SwiftUI
import TeacherKit

/// One visit to a class's Observations. The model goes with it, and every private note it was showing.
struct ObservationsPage: View {
  @State private var model: ObservationsModel

  init(desk: Desk, classId: Door.ClassId) { _model = State(initialValue: ObservationsModel(desk, classId)) }

  var body: some View { ObservationsFeed(model: model).focusedSceneValue(model) }
}
