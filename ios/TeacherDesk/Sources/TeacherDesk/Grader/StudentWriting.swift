import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// What a student typed, on a white sheet the width of a page (features/grader/web/Writing.tsx).
struct StudentWriting: View {
  let cell: Door.Cell
  let id: Door.HandInId
  /// Whose it is, where two or more of a group wrote.
  let by: String
  @Environment(Desk.self) private var desk
  @State private var blocks: [Door.WritingBlock]?
  @State private var hasFailed = false
  @State private var tries = 0

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !by.isEmpty {
        Text(by).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      }
      VStack(alignment: .leading, spacing: 10) {
        if let blocks {
          ForEach(blocks.indices, id: \.self) { block(blocks[$0]) }
        } else {
          said.frame(maxWidth: .infinity)
        }
      }
      .textSelection(.enabled)
      .padding(.horizontal, 36)
      .padding(.vertical, 32)
      .frame(maxWidth: .infinity, minHeight: 480, alignment: .topLeading)
      .foregroundStyle(.black)
      .background(.white)
      // Paper, white with dark words by night too.
      .environment(\.colorScheme, .light)
      .shadow(color: .black.opacity(0.12), radius: 6, y: 2)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(by.isEmpty ? Labels.writing : by)
    .task(id: tries) {
      let came = try? await desk.door.openWriting(cell, id: id)
      if !Task.isCancelled { (blocks, hasFailed) = (came, came == nil) }
    }
  }

  private var said: WorkSaid {
    if hasFailed { return WorkSaid(words: Labels.writingFailed, again: { tryAgain() }) }
    return WorkSaid(words: Labels.writingOpening, again: nil)
  }

  private func tryAgain() {
    hasFailed = false
    tries += 1
  }

  @ViewBuilder private func block(_ block: Door.WritingBlock) -> some View {
    switch block.kind {
    case .p: words(block.lines.first)
    case .h1: words(block.lines.first, size: 24, isHeading: true)
    case .h2: words(block.lines.first, size: 19, isHeading: true)
    case .ul, .ol:
      VStack(alignment: .leading, spacing: 4) {
        ForEach(block.lines.indices, id: \.self) { at in
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(block.kind == .ul ? "•" : "\(Self.number(at, in: block.lines)).").monospacedDigit()
            words(block.lines[at])
          }
          .padding(.leading, 8 + 22 * block.lines[at].depth)
        }
      }
    case .table:
      Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
        ForEach(block.rows.indices, id: \.self) { row in
          GridRow {
            ForEach(block.rows[row].indices, id: \.self) { at in
              words(block.rows[row][at])
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .border(.gray.opacity(0.6), width: 0.5)
            }
          }
        }
      }
    }
  }

  /// An item's number among those as deep as it, which start again under each item over them.
  private static func number(_ at: Int, in lines: [Door.WritingLine]) -> Int {
    let depth = lines[at].depth
    let before = lines[..<at].reversed().prefix { $0.depth >= depth }
    return before.count { $0.depth == depth } + 1
  }

  private func words(_ line: Door.WritingLine?, size: CGFloat = 16, isHeading: Bool = false) -> some View {
    var all = AttributedString()
    for run in line?.runs ?? [] { all += Self.words(run, size: size, isHeading: isHeading) }
    return Text(all.characters.isEmpty ? " " : all)
      .lineSpacing(5)
      .fixedSize(horizontal: false, vertical: true)
      .accessibilityAddTraits(isHeading ? .isHeader : [])
  }

  private static func words(_ run: Door.WritingRun, size: CGFloat, isHeading: Bool) -> AttributedString {
    var words = AttributedString(run.text)
    var font = Font.system(size: run.raised == .none ? size : size * 0.75)
    if run.isBold || isHeading { font = font.bold() }
    if run.isItalic { font = font.italic() }
    words.swiftUI.font = font
    // A link's words only: it is never one to follow.
    if run.isUnderlined || run.isLink { words.swiftUI.underlineStyle = .single }
    switch run.raised {
    case .sup: words.swiftUI.baselineOffset = size * 0.35
    case .sub: words.swiftUI.baselineOffset = -size * 0.15
    case .none: break
    }
    words.swiftUI.backgroundColor = highlight(run.highlight)
    return words
  }

  /// A student's highlight, in today's own colours (shared/writing-marks.css).
  private static func highlight(_ colour: Door.WritingRun.Highlight) -> Color? {
    switch colour {
    case .y: Look.colour("#fff176")
    case .g: Look.colour("#b9f6ca")
    case .b: Look.colour("#b3e5fc")
    case .p: Look.colour("#f8bbd0")
    case .none: nil
    }
  }
}
