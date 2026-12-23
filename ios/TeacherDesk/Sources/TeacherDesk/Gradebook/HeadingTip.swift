import AppKit
import SwiftUI
import TeacherKit

/// A heading: an assessment's title, or in Competencies a code under one.
enum Heading: Equatable {
  /// By its place among the assessments, and a code's by its column.
  case title(Int)
  case code(Int)
}

/// What a heading stands for in full (web/HeadingTip.tsx).
struct HeadingAbout: Equatable {
  /// Empty for a title, or a criterion, whose name is not a code.
  var code = ""
  let words: String
  var folder = ""
  var iCan: [String] = []
}

struct HeadingTip: View {
  let about: HeadingAbout

  static let widest: CGFloat = 260

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text("\(Text(about.code).bold())\(about.code.isEmpty ? "" : " ")\(about.words)")
      if !about.folder.isEmpty { Text(about.folder).opacity(0.75) }
      ForEach(about.iCan, id: \.self) { statement in
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(verbatim: "•")
          Text(statement)
        }
        .padding(.top, statement == about.iCan.first ? 6 : 0)
      }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.surface)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .background(Look.text, in: .rect(cornerRadius: Look.radiusSm))
  }
}

/// When a heading's tip shows: after the pointer has rested on it, or at once when a key or a click goes to it.
@MainActor
final class HeadingTips {
  weak var grid: GridScroll?
  var pause: Duration = .milliseconds(400)
  private(set) var shown: HeadingAbout?
  private var resting: Heading?
  private var waiting: Task<Void, Never>?
  private let panel = CardPanel()

  /// The pointer is on a heading, or on none.
  func rest(on heading: Heading?) {
    guard heading != resting else { return }
    close()
    resting = heading
    guard let heading else { return }
    waiting = Task { [weak self, pause] in
      try? await Task.sleep(for: pause)
      if !Task.isCancelled { self?.show(heading) }
    }
  }

  func show(_ heading: Heading) {
    close()
    guard let grid, let about = grid.shown.about(heading), let window = grid.window else { return }
    shown = about
    let under = window.convertToScreen(grid.heads.convert(grid.shown.box(of: heading), to: nil))
    panel.show(HeadingTip(about: about), within: HeadingTip.widest, over: window) { size in
      CardPanel.centred(size, under: under, in: window.frame)
    }
  }

  func close() {
    waiting?.cancel()
    shown = nil
    panel.hide()
  }
}
