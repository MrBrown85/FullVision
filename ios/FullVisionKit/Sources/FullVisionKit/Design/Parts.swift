import SwiftUI

/// A page: one column of cards on grey, no wider than reads well on an iPad.
/// `lazy`: the column itself is a lazy stack, so a long list makes its cards only as they come near. A lazy stack
/// must be the column, not inside it: one in a plain stack is measured in the scroll view's sizing pass with no visible
/// area, and its estimates moved the end of the page every pass, a loop that froze the Assignments tab (Dec 19).
public struct Screen<Content: View>: View {
  var lazy = false
  @ViewBuilder var content: Content

  public init(lazy: Bool = false, @ViewBuilder content: () -> Content) {
    (self.lazy, self.content) = (lazy, content())
  }

  public var body: some View {
    ScrollView {
      Group {
        if lazy {
          LazyVStack(alignment: .leading, spacing: 16) { content }
        } else {
          VStack(alignment: .leading, spacing: 16) { content }
        }
      }
      .padding(.horizontal, 16)
      .padding(.bottom, 24)
      .frame(maxWidth: 720)
      .frame(maxWidth: .infinity)
    }
    .background(Color.page)
  }
}

public struct Card<Content: View>: View {
  var padding: CGFloat = 16
  @ViewBuilder var content: Content

  public init(padding: CGFloat = 16, @ViewBuilder content: () -> Content) {
    (self.padding, self.content) = (padding, content())
  }

  public var body: some View {
    VStack(alignment: .leading, spacing: 0) { content }
      .padding(padding)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(.white)
      .clipShape(.rect(cornerRadius: 20))
      .shadow(color: .black.opacity(0.07), radius: 3, y: 1)
  }
}

public struct CardTitle: View {
  let text: String
  public init(_ text: String) { self.text = text }

  public var body: some View {
    Text(text).font(.title3.bold()).padding(.bottom, 8).accessibilityAddTraits(.isHeader)
  }
}

/// The teacher's words.
public struct Said: View {
  let text: String

  public init(text: String) { self.text = text }

  public var body: some View {
    Text(text)
      .padding(.horizontal, 16)
      .padding(.vertical, 12)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Color.said, in: .rect(cornerRadius: 16))
  }
}

/// Two things side by side, or the second under the first when the text is large.
public struct Pair<Leading: View, Trailing: View>: View {
  @ViewBuilder var leading: Leading
  @ViewBuilder var trailing: Trailing

  public init(@ViewBuilder leading: () -> Leading, @ViewBuilder trailing: () -> Trailing) {
    (self.leading, self.trailing) = (leading(), trailing())
  }

  public var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        leading
        Spacer(minLength: 0)
        trailing
      }
      .lineLimit(1)
      VStack(alignment: .leading, spacing: 2) {
        leading
        trailing
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

public struct Chevron: View {
  public init() {}

  public var body: some View {
    Image(systemName: "chevron.right")
      .font(.footnote.weight(.semibold))
      .foregroundStyle(Color.quietMark)
      .accessibilityHidden(true)
  }
}

/// Side by side, and on to the next line when there is no more room.
public struct Flow: Layout {
  var spacing: CGFloat = 8

  public init(spacing: CGFloat = 8) { self.spacing = spacing }

  public func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let frames = frames(subviews, width: proposal.width ?? .infinity)
    return CGSize(width: frames.map(\.maxX).max() ?? 0, height: frames.map(\.maxY).max() ?? 0)
  }
  public func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (view, frame) in zip(subviews, frames(subviews, width: bounds.width)) {
      view.place(
        at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY), proposal: ProposedViewSize(frame.size))
    }
  }

  private func frames(_ subviews: Subviews, width: CGFloat) -> [CGRect] {
    var at = CGPoint.zero, row: CGFloat = 0
    return subviews.map { view in
      let size = view.sizeThatFits(ProposedViewSize(width: width, height: nil))
      if at.x > 0, at.x + size.width > width + 0.5 { (at, row) = (CGPoint(x: 0, y: at.y + row + spacing), 0) }
      defer { (at.x, row) = (at.x + size.width + spacing, max(row, size.height)) }
      return CGRect(origin: at, size: size)
    }
  }
}

/// As many equal columns as the widest of them fits, in even rows.
public struct Columns: Layout {
  var spacing: CGFloat = 8

  public init(spacing: CGFloat = 8) { self.spacing = spacing }

  public func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width =
      proposal.width ?? ideal(subviews) * CGFloat(subviews.count) + spacing * CGFloat(max(0, subviews.count - 1))
    let heights = rows(subviews, width).map(\.height)
    return CGSize(width: width, height: heights.reduce(0, +) + spacing * CGFloat(max(0, heights.count - 1)))
  }
  public func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    var y = bounds.minY
    for row in rows(subviews, bounds.width) {
      for (at, view) in row.views.enumerated() {
        let x = bounds.minX + CGFloat(at) * (row.column + spacing)
        view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(width: row.column, height: row.height))
      }
      y += row.height + spacing
    }
  }

  private func ideal(_ subviews: Subviews) -> CGFloat {
    subviews.map { $0.sizeThatFits(.unspecified).width }.max() ?? 0
  }

  /// One row of the grid: its views, each one's width, and the tallest one's height.
  private struct Row {
    let views: ArraySlice<LayoutSubview>
    let column: CGFloat
    let height: CGFloat
  }

  private func rows(_ subviews: Subviews, _ width: CGFloat) -> [Row] {
    guard !subviews.isEmpty else { return [] }
    let fit = max(1, min(subviews.count, Int((width + spacing) / (ideal(subviews) + spacing))))
    let count = Int((Double(subviews.count) / (Double(subviews.count) / Double(fit)).rounded(.up)).rounded(.up))
    let column = max(0, (width - spacing * CGFloat(count - 1)) / CGFloat(count))
    let all = Array(subviews)
    return stride(from: 0, to: all.count, by: count).map { at in
      let views = all[at..<min(at + count, all.count)]
      let height = views.map { $0.sizeThatFits(ProposedViewSize(width: column, height: nil)).height }.max() ?? 0
      return Row(views: views, column: column, height: height)
    }
  }
}

/// A list that did not come.
public struct DidNotLoad: View {
  let title: String
  let again: () async -> Void

  public init(title: String, again: @escaping () async -> Void) { (self.title, self.again) = (title, again) }

  public var body: some View {
    ContentUnavailableView {
      Label(title, systemImage: "wifi.exclamationmark")
    } description: {
      Text("Check the internet connection and try again.")
    } actions: {
      Button("Try Again", systemImage: "arrow.clockwise") { Task { await again() } }.buttonStyle(.borderedProminent)
    }
  }
}

/// One of a list to choose from: a round mark when one is taken, a square when several are.
public struct PickRow: View {
  let title: String
  let isOn: Bool
  let one: Bool
  let press: () -> Void

  public init(title: String, isOn: Bool, one: Bool, press: @escaping () -> Void) {
    (self.title, self.isOn, self.one, self.press) = (title, isOn, one, press)
  }

  public var body: some View {
    Button(action: press) {
      HStack(spacing: 12) {
        Image(
          systemName: one ? (isOn ? "largecircle.fill.circle" : "circle") : (isOn ? "checkmark.square.fill" : "square")
        )
        .font(.title3).foregroundStyle(isOn ? Color.action : Color.quietMark).contentTransition(.symbolEffect(.replace))
        .accessibilityHidden(true)
        Text(title).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
        Spacer(minLength: 0)
      }
      .frame(minHeight: 32)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .sensoryFeedback(.selection, trigger: isOn)
  }
}

extension View {
  /// A sheet that opens half way up, on a solid ground. iOS draws a half sheet in clear glass, and what is behind it
  /// shows through the words.
  public func halfSheet(_ heights: Set<PresentationDetent> = [.medium, .large]) -> some View {
    presentationDetents(heights).presentationBackground(Color(.systemGroupedBackground))
  }
}
