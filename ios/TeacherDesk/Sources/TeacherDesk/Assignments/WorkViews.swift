import Observation
import TeacherKit

/// Which of Assess, Calendar and Bulk Edit was pressed, until a read of the page agrees. It shows at once: that it was
/// chosen is kept, and the whole page is read again, behind it. Waiting for that read held the page still for a quarter of
/// a second (Dec 25 2026).
@MainActor @Observable
final class WorkViews {
  fileprivate var pressed: Door.AssignView?
  /// The same, once it can be drawn.
  fileprivate var ready: Door.AssignView?
  /// How many choices are still on their way to be kept.
  @ObservationIgnored fileprivate var keeping = 0
  /// Bulk Edit's list, read before it is drawn.
  @ObservationIgnored fileprivate(set) var bulk: BulkModel?

  /// A read of the page is in. One from before the last press still says the view that was left.
  func hasRead(_ view: Door.AssignView) {
    if keeping == 0, view == pressed { (pressed, ready) = (nil, nil) }
  }
}

extension AssignmentsModel {
  /// What the page shows.
  var view: Door.AssignView { views.ready ?? page?.view ?? .assess }
  /// What the switch says.
  var chosenView: Door.AssignView { views.pressed ?? view }

  func choose(_ next: Door.AssignView) {
    guard next != chosenView else { return }
    views.pressed = next
    views.keeping += 1
    // The boxes go with Assess, and what is still being typed in one is saved.
    Task { await boxes.finish() }
    Task {
      defer { views.keeping -= 1 }
      if next == .bulk { await readBulk() }
      // Another was pressed meanwhile, and that one is kept.
      guard views.pressed == next else { return }
      views.ready = next
      // With the view, not after it: the new page was laid out twice, beside the student list and then without it.
      if desk.place == .page(.assignments) { desk.isListAway = next != .assess }
      do {
        try await desk.door.setAssignView(next)
      } catch {
        if views.pressed == next { (views.pressed, views.ready) = (nil, nil) }
      }
    }
  }

  /// A new list each time: its filters, its sort and its ticks are let go when it is left. It takes a few milliseconds, and
  /// is not waited for if something else has the engine.
  private func readBulk() async {
    let list = BulkModel(self)
    views.bulk = list
    Task { await list.read() }
    for _ in 0..<15 where list.table == nil { try? await Task.sleep(for: .milliseconds(4)) }
  }
}
