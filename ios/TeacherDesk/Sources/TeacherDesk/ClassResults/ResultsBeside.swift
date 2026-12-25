import SwiftUI

extension View {
  /// Class Results beside this page, which narrows to make room as it slides in, or over it where there is no room beside
  /// (ui/SidePanel.tsx). Apple's inspector has a speed of its own.
  func resultsBeside(_ results: ClassResults, _ page: any ResultsBeside) -> some View {
    modifier(SideResults(results: results, page: page))
  }
}

private struct SideResults: ViewModifier {
  let results: ClassResults
  /// The panel stays while it slides away, and the page must not stay with it.
  weak let page: (any ResultsBeside)?
  @Environment(\.accessibilityReduceMotion) private var isStill
  /// How wide the teacher has dragged it.
  @AppStorage("class-results-width") private var kept = Self.first
  @State private var dragged: CGFloat?
  @State private var isIn = false
  /// The page has given it room.
  @State private var hasRoom = false
  @State private var total: CGFloat = 0

  private static let first = 680.0
  private static let least: CGFloat = 380
  /// Narrower than this, the page keeps its width and the panel is over it.
  private static let beside: CGFloat = 1100
  private static let leftForPage: CGFloat = 360

  private var isOver: Bool { total <= Self.beside }
  private func within(_ width: CGFloat) -> CGFloat {
    min(max(width, Self.least), max(isOver ? total : total - Self.leftForPage, Self.least))
  }
  private var width: CGFloat { dragged ?? within(kept) }

  func body(content: Content) -> some View {
    HStack(spacing: 0) {
      content.frame(maxWidth: .infinity)
      Color.clear.frame(width: hasRoom && !isOver ? width : 0)
    }
    .overlay(alignment: .trailing) {
      // It keeps its whole width as it moves, so it slides and is never squeezed.
      if isIn { panel.transition(isStill ? .opacity : .move(edge: .trailing)) }
    }
    .clipped()
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      total = $0
    }
    .onChange(of: results.openOn != nil) { turn($1) }
    .onAppear { (isIn, hasRoom) = (results.openOn != nil, results.openOn != nil) }
  }

  private var panel: some View {
    ResultsPanel(results: results, page: page)
      .frame(width: width)
      .frame(maxHeight: .infinity)
      .background { Look.surface.shaded(isOver ? Look.shadowPanel : []) }
      .overlay(alignment: .leading) { Look.dividerMedium.frame(width: 1) }
      .overlay(alignment: .leading) { edge }
      // Not `disabled`, which draws all of it again just as it starts to go.
      .allowsHitTesting(isIn)
  }

  /// Drags it wider or narrower.
  private var edge: some View {
    Color.clear.frame(width: 9).contentShape(.rect).offset(x: -4)
      .pointerStyle(.columnResize)
      .gesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .global)
          .onChanged { dragged = within(within(kept) - $0.translation.width) }
          .onEnded { _ in
            if let dragged { kept = dragged }
            dragged = nil
          }
      )
      .accessibilityHidden(true)
  }

  /// Under Reduce Motion it fades where it is, and the page takes its room back once it has gone.
  private func turn(_ isOpen: Bool) {
    guard isStill else {
      return withAnimation(isOpen ? Look.motionEase(Look.motionPanel) : Look.motionEaseIn(ClassResults.leaving)) {
        (isIn, hasRoom) = (isOpen, isOpen)
      }
    }
    if isOpen { hasRoom = true }
    withAnimation(Look.motionEase(Look.motionFast)) {
      isIn = isOpen
    } completion: {
      if !isIn { hasRoom = false }
    }
  }
}
