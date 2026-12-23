import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Folder tabs on the panel they open: the open one is the panel's own colour, and covers its top edge
/// (features/student/web/Student.module.css). Apple's tabs have no second line for a figure.
struct StudentTabs<Panel: View>: View {
  let shown: Rules.StudentPageShown
  let choose: (Rules.StudentTabId) -> Void
  @ViewBuilder let panel: Panel
  @FocusState private var hasKeyboard: Bool

  var body: some View {
    VStack(spacing: 0) {
      // As wide as the panel where each has room for its words. Where they don't fit, they scroll sideways.
      ViewThatFits(in: .horizontal) {
        row(isNarrow: false)
        ScrollViewReader { scroll in
          ScrollView(.horizontal) { row(isNarrow: true) }
            .scrollIndicators(.never)
            .onChange(of: shown.tab, initial: true) { scroll.scrollTo(shown.tab) }
        }
      }
      .focusable()
      .focused($hasKeyboard)
      .focusEffectDisabled()
      .onKeyPress(keys: [.leftArrow, .rightArrow, .home, .end]) { press in move(press.key) }
      .accessibilityElement(children: .contain)
      .accessibilityAddTraits(.isTabBar)
      .accessibilityLabel(Labels.tabs)
      .padding(.bottom, -1)
      .zIndex(1)
      panel
        .frame(maxWidth: .infinity)
        .padding(.horizontal, Look.space5)
        .padding(.top, Look.space1)
        .padding(.bottom, Look.space5)
        .background(Look.surface, in: paper)
        .overlay { paper.strokeBorder(Look.dividerMedium) }
    }
  }

  private var paper: UnevenRoundedRectangle {
    let (first, last) = (shown.tab == shown.tabs.first?.id, shown.tab == shown.tabs.last?.id)
    return UnevenRoundedRectangle(
      topLeadingRadius: first ? 0 : Look.radius, bottomLeadingRadius: Look.radius, bottomTrailingRadius: Look.radius,
      topTrailingRadius: last ? 0 : Look.radius)
  }

  /// The arrows go round; Home and End go to the first and the last.
  private func move(_ key: KeyEquivalent) -> KeyPress.Result {
    let tabs = shown.tabs
    guard let at = tabs.firstIndex(where: { $0.id == shown.tab }) else { return .ignored }
    let to =
      switch key {
      case .leftArrow: (at + tabs.count - 1) % tabs.count
      case .rightArrow: (at + 1) % tabs.count
      case .home: 0
      default: tabs.count - 1
      }
    choose(tabs[to].id)
    return .handled
  }

  private func row(isNarrow: Bool) -> some View {
    HStack(alignment: .bottom, spacing: Look.space1) {
      ForEach(shown.tabs) { tab in
        let isOpen = tab.id == shown.tab
        Button {
          choose(tab.id)
        } label: {
          FolderTab(tab: tab, isOpen: isOpen, isNarrow: isNarrow, hasKeyboard: isOpen && hasKeyboard)
        }
        .buttonStyle(.plain)
        .focusable(false)
        .accessibilityLabel("\(tab.name), \(tab.figure)")
        .accessibilityAddTraits(isOpen ? .isSelected : [])
      }
    }
  }
}

private struct FolderTab: View {
  let tab: Rules.StudentTab
  let isOpen: Bool
  let isNarrow: Bool
  let hasKeyboard: Bool
  @State private var isOver = false

  var body: some View {
    let shape = UnevenRoundedRectangle(topLeadingRadius: 10, topTrailingRadius: 10)
    VStack(spacing: 3) {
      Text(tab.name).font(.system(size: isNarrow ? Look.textMd : Look.textLg, weight: .semibold))
      figure
    }
    .fixedSize()
    .padding(.horizontal, Look.space2)
    .padding(.top, 9)
    .padding(.bottom, isOpen ? 11 : 10)
    .frame(maxWidth: .infinity)
    .background(isOpen ? Look.surface : isOver ? Look.overlayPressed : Look.segTrack, in: shape)
    .overlay { if isOpen { OpenEdge().stroke(Look.dividerMedium) } }
    .overlay { if hasKeyboard { shape.inset(by: 2).stroke(Look.active, lineWidth: 2) } }
    .padding(.bottom, isOpen ? 0 : 1)
    .contentShape(.rect)
    .onHover { isOver = $0 }
  }

  @ViewBuilder private var figure: some View {
    if let needs = tab.needs {
      let isMissing = needs == .missing
      Text(tab.figure)
        .font(.system(size: Look.textXs, weight: .semibold))
        .foregroundStyle(isMissing ? Look.noticeText : Look.link)
        .padding(.horizontal, 7)
        .frame(height: 18)
        .background(isMissing ? Look.noticeBg : Look.activeLight, in: .capsule)
        .overlay { if isMissing { Capsule().strokeBorder(Look.noticeEdge) } }
    } else {
      Text(tab.figure)
        .font(.system(size: Look.textSm, weight: .medium))
        .foregroundStyle(isOpen ? Look.link : Look.text2)
        .frame(height: 18)
    }
  }
}

/// The open tab's edge on every side but its foot, which is the panel's.
private struct OpenEdge: Shape {
  func path(in rect: CGRect) -> Path {
    let (box, round) = (rect.insetBy(dx: 0.5, dy: 0.5), CGFloat(9.5))
    var path = Path()
    path.move(to: CGPoint(x: box.minX, y: rect.maxY))
    path.addArc(
      tangent1End: CGPoint(x: box.minX, y: box.minY), tangent2End: CGPoint(x: box.maxX, y: box.minY), radius: round)
    path.addArc(
      tangent1End: CGPoint(x: box.maxX, y: box.minY), tangent2End: CGPoint(x: box.maxX, y: rect.maxY), radius: round)
    path.addLine(to: CGPoint(x: box.maxX, y: rect.maxY))
    return path
  }
}
