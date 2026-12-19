import SwiftUI

/// A page: one column of cards on grey, no wider than reads well on an iPad.
struct Screen<Content: View>: View {
  @ViewBuilder var content: Content

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) { content }
        .padding(.horizontal, 16)
        .padding(.bottom, 24)
        .frame(maxWidth: 720)
        .frame(maxWidth: .infinity)
    }
    .background(Color.page)
  }
}

struct Card<Content: View>: View {
  var padding: CGFloat = 16
  @ViewBuilder var content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 0) { content }
      .padding(padding)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(.white)
      .clipShape(.rect(cornerRadius: 20))
      .shadow(color: .black.opacity(0.07), radius: 3, y: 1)
  }
}

struct CardTitle: View {
  let text: String
  init(_ text: String) { self.text = text }

  var body: some View {
    Text(text).font(.title3.bold()).padding(.bottom, 8).accessibilityAddTraits(.isHeader)
  }
}

/// The teacher's words.
struct Said: View {
  let text: String

  var body: some View {
    Text(text)
      .padding(.horizontal, 16)
      .padding(.vertical, 12)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Color.said, in: .rect(cornerRadius: 16))
  }
}

/// Two things side by side, or the second under the first when the text is large.
struct Pair<Leading: View, Trailing: View>: View {
  @ViewBuilder var leading: Leading
  @ViewBuilder var trailing: Trailing

  var body: some View {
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

struct Chevron: View {
  var body: some View {
    Image(systemName: "chevron.right")
      .font(.footnote.weight(.semibold))
      .foregroundStyle(Color.quietMark)
      .accessibilityHidden(true)
  }
}

/// Side by side, and on to the next line when there is no more room.
struct Flow: Layout {
  var spacing: CGFloat = 8

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let frames = frames(subviews, width: proposal.width ?? .infinity)
    return CGSize(width: frames.map(\.maxX).max() ?? 0, height: frames.map(\.maxY).max() ?? 0)
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (view, frame) in zip(subviews, frames(subviews, width: bounds.width)) {
      view.place(at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY), proposal: ProposedViewSize(frame.size))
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
