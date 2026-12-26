import Observation
import SwiftUI
import TeacherKit

/// The rubric's edge beside a student's work: how wide the rubric is, and whether it floats over the work
/// (features/grader/model/edgeKept.ts). It is kept on this Mac.
@MainActor @Observable
final class WorkEdge {
  /// Glides to its other size or place, as on the web.
  static let glide = Look.motionEase(0.18)

  private(set) var laid: Rules.EdgeLaid?
  /// Where a drag has it.
  private(set) var dragged: Double?
  private(set) var total = 0.0
  @ObservationIgnored private let rules: Rules
  /// The work fits what a smaller rubric has given it.
  @ObservationIgnored var hasGoneSmall: () -> Void = {}

  init(_ rules: Rules) { self.rules = rules }

  /// Narrower than this, the work is over the rubric and there is no edge between them.
  static let stacked = 876.0
  var isStacked: Bool { total > 0 && total <= Self.stacked }
  var isOver: Bool { laid?.isOver ?? false }
  var width: Double { dragged ?? laid?.width ?? 560 }

  /// `total`: how wide the Grader is.
  func measure(_ total: Double) {
    self.total = total
    Task { await read() }
  }

  private func read(_ animation: Animation? = nil) async {
    guard let now = try? await rules.readEdge(total) else { return }
    withAnimation(NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? nil : animation) {
      (laid, dragged) = (now, nil)
    }
  }

  private func keep(_ animation: Animation?, _ save: @escaping (Rules, Double) async throws -> Void) {
    Task {
      try? await save(rules, total)
      let wasSmall = laid?.isSmall
      await read(animation)
      if wasSmall == false, laid?.isSmall == true { hasGoneSmall() }
    }
  }

  func drag(to width: Double) {
    guard let laid else { return }
    dragged = min(max(width, laid.least), laid.most)
  }

  func drop() {
    guard let dragged else { return }
    keep(nil) { try await $0.edgeDropped($1, width: dragged) }
  }

  /// Escape during a drag puts the width back.
  func cancel() { dragged = nil }

  func swapSize() { keep(Self.glide) { try await $0.edgeSwapped($1) } }
  func swapPlace() { keep(Self.glide) { rules, _ in try await rules.overSwapped() } }
  func nudge(isWider: Bool) { keep(nil) { try await $0.edgeNudged($1, isWider: isWider) } }
}

/// The handle on the edge: dragged, it sets the rubric's width, and a press goes from the large to the small.
struct EdgeHandle: View {
  let edge: WorkEdge
  let focus: FocusState<Grader.Focus?>.Binding
  @State private var from: Double?
  /// The drag has moved it.
  @State private var isBegun = false
  @State private var isUnder = false

  static let width: CGFloat = 20

  var body: some View {
    Image(systemName: "chevron.right")
      .font(.system(size: 9, weight: .bold))
      .foregroundStyle(isUnder || from != nil ? Look.text : Look.text2)
      .scaleEffect(x: edge.laid?.isSmall == true ? -1 : 1)
      .frame(width: Self.width, height: 48)
      .onSurface(10, Look.shadowSm)
      .overlay {
        RoundedRectangle(cornerRadius: 10)
          .strokeBorder(
            focus.wrappedValue == .edge ? Look.active : Look.dividerStrong,
            lineWidth: focus.wrappedValue == .edge ? 2 : 1)
      }
      .contentShape(.rect)
      .onHover { isUnder = $0 }
      .pointerStyle(.columnResize)
      .gesture(
        DragGesture(minimumDistance: 0, coordinateSpace: .global)
          .onChanged { drag in
            if from == nil {
              guard abs(drag.translation.width) >= 4 else { return }
              from = edge.width
            }
            // Escape ended it, though the button is still down.
            if let from, isBegun, edge.dragged == nil { return }
            if let from { edge.drag(to: from - drag.translation.width) }
            isBegun = from != nil
          }
          .onEnded { _ in
            if from == nil { edge.swapSize() } else { edge.drop() }
            (from, isBegun) = (nil, false)
          }
      )
      .focusable()
      .focusEffectDisabled()
      .focused(focus, equals: .edge)
      .help(Rules.GraderLabels.rubricWidth)
      .accessibilityElement()
      .accessibilityLabel(Rules.GraderLabels.rubricWidth)
      .accessibilityValue(edge.laid?.words ?? "")
      .accessibilityAdjustableAction { edge.nudge(isWider: $0 == .increment) }
      .accessibilityAction { edge.swapSize() }
  }
}
