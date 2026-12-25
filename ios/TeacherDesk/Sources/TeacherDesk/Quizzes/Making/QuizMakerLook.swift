import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// The questions with what goes beside them. Wide, Evidence and Quiz Settings are at the right; else they are under the
/// questions, side by side while there is room (web/making/Maker.module.css, `.split` and `.side`).
struct QuizMakerSplit: Layout {
  private static let wide: CGFloat = 1081
  private static let side: CGFloat = 320
  private static let pair: CGFloat = 600
  private static let gap = Look.space4

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions(by: .init(width: Self.pair, height: 0)).width
    return CGSize(width: width, height: places(width, subviews).map(\.maxY).max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (view, place) in zip(subviews, places(bounds.width, subviews)) {
      view.place(
        at: CGPoint(x: bounds.minX + place.minX, y: bounds.minY + place.minY),
        proposal: .init(width: place.width, height: place.height))
    }
  }

  /// The questions first, then each panel.
  private func places(_ width: CGFloat, _ views: Subviews) -> [CGRect] {
    guard let first = views.first else { return [] }
    let isWide = width >= Self.wide
    let main = isWide ? width - Self.side - Self.gap : width
    var found = [CGRect(origin: .zero, size: CGSize(width: main, height: tall(first, main)))]
    let isPair = !isWide && width >= Self.pair
    let each = isWide ? Self.side : isPair ? (width - Self.gap) / 2 : width
    var at = CGPoint(x: isWide ? main + Self.gap : 0, y: isWide ? 0 : found[0].maxY + Self.gap)
    for view in views.dropFirst() {
      found.append(CGRect(origin: at, size: CGSize(width: each, height: tall(view, each))))
      if isPair { at.x += each + Self.gap } else { at.y = found[found.count - 1].maxY + Self.gap }
    }
    return found
  }

  private func tall(_ view: Subviews.Element, _ width: CGFloat) -> CGFloat {
    view.sizeThatFits(.init(width: width, height: nil)).height
  }
}

/// A passage's, and each kind of question's, as the web draws them (web/making/KindIcon.tsx), in its box of 16.
struct QuizKindIcon: View {
  /// Nil is a passage.
  let kind: Door.QuizQuestionKind?

  var body: some View {
    Canvas { drawn, size in
      drawn.scaleBy(x: size.width / 16, y: size.height / 16)
      drawn.stroke(path, with: .foreground, style: .init(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
    }
    .frame(width: 14, height: 14)
    .accessibilityHidden(true)
  }

  private var path: Path {
    switch kind {
    case .choice:
      Path {
        dots(&$0, 3); lines(&$0, [(7, 4), (14, 4)], [(7, 12), (14, 12)])
      }
    case .trueFalse:
      Path { lines(&$0, [(1.5, 8.5), (3.5, 10.5), (7, 6.5)], [(10, 5.5), (14.5, 10)], [(14.5, 5.5), (10, 10)]) }
    case .number:
      Path {
        lines(
          &$0, [(6, 2.5), (4.5, 13.5)], [(11.5, 2.5), (10, 13.5)], [(2.5, 6), (13.5, 6)], [(2, 10.5), (13, 10.5)])
      }
    case .text: Path { lines(&$0, [(2, 4), (14, 4)], [(2, 8), (14, 8)], [(2, 12), (9.5, 12)]) }
    case .short:
      Path {
        $0.addRoundedRect(in: CGRect(x: 1.5, y: 5, width: 13, height: 6), cornerSize: .init(width: 1.5, height: 1.5))
        lines(&$0, [(4, 8), (8, 8)])
      }
    case .blanks:
      Path {
        lines(&$0, [(1.5, 6), (4.5, 6)], [(11.5, 6), (14.5, 6)], [(1.5, 11), (7.5, 11)], [(6, 6.5), (10, 6.5)])
      }
    case .match:
      Path {
        dots(&$0, 3); dots(&$0, 13); lines(&$0, [(4.5, 4.5), (11.5, 11.5)], [(4.5, 11.5), (11.5, 4.5)])
      }
    case .order:
      Path {
        lines(&$0, [(6, 3.5), (14, 3.5)], [(6, 8), (14, 8)], [(6, 12.5), (14, 12.5)], [(2, 2.5), (2, 5.5)])
        lines(&$0, [(1.5, 10.5), (3, 10.5), (1.5, 13), (3, 13)])
      }
    case nil: book
    }
  }

  private var book: Path {
    let at = { (x: CGFloat, y: CGFloat) in CGPoint(x: x, y: y) }
    return Path {
      $0.move(to: at(8, 4))
      $0.addCurve(to: at(2, 2.5), control1: at(6.5, 3), control2: at(4.5, 2.5))
      $0.addLine(to: at(2, 12.5))
      $0.addCurve(to: at(8, 14), control1: at(4.5, 12.5), control2: at(6.5, 13))
      $0.addCurve(to: at(14, 12.5), control1: at(9.5, 13), control2: at(11.5, 12.5))
      $0.addLine(to: at(14, 2.5))
      $0.addCurve(to: at(8, 4), control1: at(11.5, 2.5), control2: at(9.5, 3))
      $0.addLine(to: at(8, 14))
    }
  }

  private func dots(_ path: inout Path, _ x: CGFloat) {
    for y in [4.0, 12.0] { path.addEllipse(in: CGRect(x: x - 1.5, y: y - 1.5, width: 3, height: 3)) }
  }

  private func lines(_ path: inout Path, _ each: [(CGFloat, CGFloat)]...) {
    for line in each { path.addLines(line.map { CGPoint(x: $0.0, y: $0.1) }) }
  }
}

/// The gray row of a question or a passage, closed (web/making/Maker.module.css, `.row`).
struct QuizMadeRow<Words: View>: View {
  let press: () -> Void
  @ViewBuilder let words: Words

  var body: some View {
    Button(action: press) {
      HStack(spacing: Look.space3) { words }
        .font(.system(size: Look.textSm))
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space2)
        .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
        .background(Look.bg, in: .rect(cornerRadius: QuizCorner.box))
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}

enum QuizCorner {
  /// The web's boxes, rows and dashed place for a picture: 10, which it has no name for.
  static let box: CGFloat = 10
}

/// Which choice is right: round for one, square for several, green with a tick once it is
/// (web/making/parts.module.css, `.key`). The mark is small. What takes a press is not.
struct QuizKey: View {
  let label: String
  let isRight: Bool
  let isMultiple: Bool
  let press: () -> Void

  var body: some View {
    let edge = RoundedRectangle(cornerRadius: isMultiple ? 6 : 14)
    Button(action: press) {
      edge.fill(isRight ? Look.mark3 : .clear).strokeBorder(isRight ? Look.mark3 : Look.border, lineWidth: 1.5)
        .overlay {
          if isRight {
            Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundStyle(Look.onMark)
          }
        }
        .frame(width: 28, height: 28)
        .contentShape(.rect.inset(by: -10))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(label)
    .accessibilityAddTraits(isRight ? .isSelected : [])
  }
}

/// A picture to press at the end of a line, with room around it (web/making/parts.module.css, `.icon`).
struct QuizIcon: View {
  let label: String
  let symbol: String
  var isOff = false
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      Image(systemName: symbol).font(.system(size: 11, weight: .semibold))
        .frame(width: 44, height: 44)
        .background(isOver && !isOff ? Look.overlayHover : .clear, in: .rect(cornerRadius: Look.radiusSm))
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .opacity(isOff ? 0.35 : 1)
    .disabled(isOff)
    .onHover { isOver = $0 }
    .help(label)
    .accessibilityLabel(label)
  }
}

/// What an answer comes to, under the boxes it is worked out from (web/making/parts.module.css, `.chip`).
struct QuizChip: View {
  let words: String

  var body: some View {
    Text(words).font(.system(size: Look.textSm, weight: .semibold))
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(Look.surface2, in: .rect(cornerRadius: 6))
  }
}
