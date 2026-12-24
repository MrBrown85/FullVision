import AppKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The card beside a piece of work while the pointer rests on it, or the keyboard is on it. Leaving it, or Escape, puts
/// it away.
@MainActor
final class RubricHover {
  weak var anchor: NSView?
  private let panel = CardPanel()
  private var waiting: Task<Void, Never>?
  private var escape: Any?

  private static let width: CGFloat = 720
  private static let gap: CGFloat = 8

  func open(after pause: Duration = .zero, _ read: @escaping @MainActor () async -> Rules.RubricCard?) {
    waiting?.cancel()
    waiting = Task { [weak self] in
      guard (try? await Task.sleep(for: pause)) != nil, let card = await read(), !Task.isCancelled else { return }
      self?.show(card)
    }
  }

  private func show(_ card: Rules.RubricCard) {
    guard let anchor, let window = anchor.window, let screen = window.screen?.visibleFrame else { return }
    let at = window.convertToScreen(anchor.convert(anchor.bounds, to: nil))
    panel.show(RubricCardShown(card: card), within: min(Self.width, screen.width / 2), over: window) {
      Self.origin($0, beside: at, in: screen)
    }
    guard escape == nil else { return }
    escape = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] key in
      guard key.keyCode == 53 else { return key }
      MainActor.assumeIsolated { self?.close() }
      return nil
    }
  }

  func close() {
    waiting?.cancel()
    panel.hide()
    if let escape { NSEvent.removeMonitor(escape) }
    escape = nil
  }

  /// Beside the card, on the side with room, and always on the screen (features/student/web/besideCard.ts).
  static func origin(_ size: NSSize, beside card: NSRect, in screen: NSRect) -> NSPoint {
    let right = card.maxX + gap
    let x = right + size.width <= screen.maxX ? right : max(screen.minX, card.minX - gap - size.width)
    let y = min(max(card.maxY - size.height, screen.minY + gap), screen.maxY - gap - size.height)
    return NSPoint(x: x, y: y)
  }
}

/// Where the card on screen is.
struct RubricAnchor: NSViewRepresentable {
  let hover: RubricHover

  func makeNSView(context: Context) -> NSView {
    let view = NSView()
    hover.anchor = view
    return view
  }
  func updateNSView(_ view: NSView, context: Context) { hover.anchor = view }
}

/// How a piece was scored: each criterion with the student's level filled in, and the comments
/// (features/student/web/RubricCard.tsx).
struct RubricCardShown: View {
  let card: Rules.RubricCard

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        VStack(alignment: .leading, spacing: 0) {
          Text(card.title).font(.system(size: Look.textMd, weight: .bold))
          Text(card.about).foregroundStyle(Look.text2)
        }
        Spacer(minLength: 0)
        LevelPill(card.percent.isEmpty ? card.mark : "\(card.mark) · \(card.percent)", card.level)
        if card.isDraft { Text(Labels.draftNotReturned).foregroundStyle(Look.text2).fixedSize() }
      }
      if !card.notGraded.isEmpty { Text(card.notGraded) }
      if !card.rows.isEmpty { rubric }
      if !card.feedback.isEmpty {
        VStack(alignment: .leading, spacing: 2) {
          Text(Labels.feedback).bold()
          Text(card.feedback).lineSpacing(2)
        }
      }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text)
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space4)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
  }

  private var rubric: some View {
    VStack(spacing: 0) {
      line {
        cell(Text(card.rubric.isEmpty ? Labels.criterion : card.rubric).bold())
        ForEach(card.levels, id: \.key) { cell(Text($0.name).bold()) }
      }
      ForEach(card.rows) { row in
        Look.border.frame(height: 1)
        line {
          cell(Text(row.name).bold())
          ForEach(row.cells, id: \.key) { level($0) }
        }
        if !row.beyond.isEmpty { said(Labels.wentBeyond, row.beyond) }
        if !row.comment.isEmpty { said(card.isSinglePoint ? Labels.workOn : Labels.comment, row.comment) }
      }
    }
    .font(.system(size: Look.textXs))
    .boxed(Look.radiusXs)
  }

  private func line(@ViewBuilder _ cells: () -> some View) -> some View {
    HStack(alignment: .top, spacing: 0) { cells() }.fixedSize(horizontal: false, vertical: true)
  }

  private func cell(_ words: Text, fill: Color = .clear, ink: Color = Look.text) -> some View {
    words
      .foregroundStyle(ink)
      .fixedSize(horizontal: false, vertical: true)
      .padding(6)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(fill)
      .overlay(alignment: .trailing) { Look.border.frame(width: 0.5) }
  }

  private func level(_ cell: Rules.RubricCardCell) -> some View {
    let level = Double(card.levels.first { $0.key == cell.key }?.level ?? 0)
    let checks = cell.checks.map { "\($0.isTicked ? "☑" : "☐") \($0.words)" }
    let words = ([(cell.isOn ? "✓ " : "") + cell.words] + checks).joined(separator: "\n")
    return self.cell(
      Text(words), fill: cell.isOn ? Look.markSoft(level) : .clear, ink: cell.isOn ? Look.markWords(level) : Look.text)
  }

  @ViewBuilder private func said(_ label: String, _ words: String) -> some View {
    Look.border.frame(height: 1)
    cell(Text("\(Text(label).bold()) \(words)"), fill: Look.bg)
  }
}
