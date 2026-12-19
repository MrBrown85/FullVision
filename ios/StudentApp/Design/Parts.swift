import SwiftUI

/// A page: one column of cards on grey, no wider than reads well on an iPad.
struct Screen<Content: View>: View {
  @ViewBuilder var content: Content

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) { content }
        .foregroundStyle(Color.ink)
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
