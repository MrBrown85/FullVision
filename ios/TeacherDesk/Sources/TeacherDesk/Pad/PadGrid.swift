#if !os(macOS)
import SwiftUI
import TeacherKit

/// The grid in the page, with the corner over its names.
struct GridBox: View {
  let shown: GridShown
  let model: GradebookModel

  var body: some View {
    PadGrid(shown: shown)
      .overlay(alignment: .topLeading) {
        GridCorner(model: model).frame(width: shown.layout.names, height: shown.layout.head)
      }
  }
}

private struct PadGrid: UIViewRepresentable {
  let shown: GridShown

  func makeUIView(context: Context) -> PadScroll { PadScroll(shown) }
  func updateUIView(_ grid: PadScroll, context: Context) { grid.show(shown) }
}

/// The Gradebook's grid under a finger, as GridScroll is under a pointer. It draws with the same files. The sheet scrolls
/// both ways; the names keep to its left side and the headings to its top.
final class PadScroll: UIScrollView {
  private var shown: GridShown
  private let marks = GridMarks()
  private let cells = PadPart()
  private let people = PadPart()
  private let heads = PadPart()

  init(_ shown: GridShown) {
    self.shown = shown
    super.init(frame: .zero)
    backgroundColor = Ink.colour(Look.surface)
    contentInsetAdjustmentBehavior = .never
    accessibilityIdentifier = "gradebook-grid"
    [cells, people, heads].forEach(addSubview)
    cells.paint = { [unowned self] _, dirty in GridCells.draw(self.shown, marks, dirty: dirty) }
    people.paint = { [unowned self] in GridNames.draw(self.shown, marks, in: $0, dirty: $1) }
    heads.paint = { [unowned self] in
      if self.shown.layout.isScores {
        GridTitles.draw(self.shown, lit: nil, in: $0, dirty: $1)
      } else {
        GridHeadings.draw(self.shown, marks, in: $0, dirty: $1)
      }
    }
    place()
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  func show(_ new: GridShown) {
    guard new != shown else { return }
    shown = new
    place()
  }

  /// Sizes every part to the sheet, and draws them again.
  private func place() {
    let layout = shown.layout
    contentSize = layout.size
    cells.bounds.size = CGSize(width: layout.wide, height: layout.tall)
    people.bounds.size = CGSize(width: layout.names, height: layout.tall)
    heads.bounds.size = CGSize(width: layout.wide + layout.lean, height: layout.head)
    [cells, people, heads].forEach { $0.clear() }
    let edges = UIEdgeInsets(top: layout.head, left: layout.names, bottom: 0, right: 0)
    (verticalScrollIndicatorInsets, horizontalScrollIndicatorInsets) = (edges, edges)
    setNeedsLayout()
  }

  /// UIKit asks at every step of a scroll: the names and the headings go along with it.
  override func layoutSubviews() {
    super.layoutSubviews()
    let layout = shown.layout
    cells.frame.origin = CGPoint(x: layout.names, y: layout.head)
    people.frame.origin = CGPoint(x: bounds.minX, y: layout.head)
    heads.frame.origin = CGPoint(x: layout.names, y: bounds.minY)
    for part in [cells, people, heads] { part.fill(part.convert(bounds, from: self)) }
  }
}

/// One part of the grid. A sheet is too big to keep drawn whole, so it is drawn a tile at a time as each comes on screen.
private final class PadPart: UIView {
  private static let side: CGFloat = 512
  /// Draws what is in the second box. The first is the whole part.
  var paint: (CGRect, CGRect) -> Void = { _, _ in }
  private var tiles: [CGPoint: Tile] = [:]

  func clear() {
    tiles.values.forEach { $0.removeFromSuperview() }
    tiles = [:]
  }

  /// Has a tile everywhere in `seen`, and lets go of those that have left it.
  func fill(_ seen: CGRect) {
    for (at, tile) in tiles where !tile.frame.intersects(seen) {
      tile.removeFromSuperview()
      tiles[at] = nil
    }
    let asked = seen.intersection(bounds)
    guard !asked.isEmpty else { return }
    let side = Self.side
    for x in stride(from: (asked.minX / side).rounded(.down) * side, to: asked.maxX, by: side) {
      for y in stride(from: (asked.minY / side).rounded(.down) * side, to: asked.maxY, by: side) {
        let at = CGPoint(x: x, y: y)
        guard tiles[at] == nil else { continue }
        let tile = Tile(frame: CGRect(x: x, y: y, width: side, height: side).intersection(bounds))
        tile.part = self
        tiles[at] = tile
        addSubview(tile)
      }
    }
  }

  private final class Tile: UIView {
    weak var part: PadPart?

    override func draw(_ dirty: CGRect) {
      guard let part else { return }
      Ink.context?.translateBy(x: -frame.minX, y: -frame.minY)
      part.paint(part.bounds, dirty.offsetBy(dx: frame.minX, dy: frame.minY))
    }
  }
}
#endif
