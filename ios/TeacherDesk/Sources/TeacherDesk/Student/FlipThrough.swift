import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// A page of a piece of work.
struct FlipPlace: Identifiable, Equatable {
  var piece: Int
  var page: Int
  /// The same all through, so the sheet stays up from page to page.
  var id: Int { 0 }
}

/// Two fingers across the trackpad: 1 for the page after, -1 for the one before. Once for each swipe.
private struct Swiped: ViewModifier {
  let turn: (Int) -> Void
  @State private var monitor: Any?
  /// How far this swipe has gone. Nil once it has turned the page.
  @State private var far: CGFloat? = 0

  init(_ turn: @escaping (Int) -> Void) { self.turn = turn }

  func body(content: Content) -> some View {
    content
      .onAppear {
        monitor = NSEvent.addLocalMonitorForEvents(matching: .scrollWheel) { event in
          hear(event)
          return event
        }
      }
      .onDisappear { monitor.map(NSEvent.removeMonitor) }
  }

  private func hear(_ event: NSEvent) {
    if event.phase == .began { far = 0 }
    guard event.phase == .changed, let was = far, abs(event.scrollingDeltaX) > abs(event.scrollingDeltaY) else {
      return
    }
    let now = was + event.scrollingDeltaX
    guard abs(now) > 60 else { return far = now }
    far = nil
    turn(now < 0 ? 1 : -1)
  }
}

/// The Grader, over the page or over its pages shown large. SwiftUI puts up only one sheet on each.
struct GradesOver: ViewModifier {
  let model: StudentModel
  let isOverPages: Bool

  func body(content: Content) -> some View {
    content.sheet(
      item: Binding {
        (model.flipping != nil) == isOverPages ? model.grading : nil
      } set: {
        model.grading = $0
      }
    ) { grader in
      GraderSheet(grader: grader, room: model.room).onDisappear { Task { await model.graded(grader) } }
    }
  }
}

/// The student's pages, large, one at a time. The arrow keys turn the page; the arrows by the title go to the next piece
/// (features/student/web/FlipThrough.tsx).
struct FlipThrough: View {
  let cards: [Rules.HandInCard]
  let model: StudentModel
  let studentId: Door.StudentId
  let close: () -> Void
  @State private var at: FlipPlace
  @FocusState private var hasKeyboard: Bool

  /// From this many pages, a strip of them shows to jump to.
  private static let stripFrom = 3

  init(
    cards: [Rules.HandInCard], start: FlipPlace, model: StudentModel, studentId: Door.StudentId,
    close: @escaping () -> Void
  ) {
    (self.cards, self.model, self.studentId, self.close) = (cards, model, studentId, close)
    _at = State(initialValue: start)
  }

  private var card: Rules.HandInCard? { cards.indices.contains(at.piece) ? cards[at.piece] : cards.first }

  var body: some View {
    VStack(spacing: Look.space2) {
      if let card {
        let pages = card.handIn.pages
        head(card)
        HStack(spacing: Look.space4) {
          if pages.count > 1 { arrow(Labels.previousPage, "chevron.left", turned(-1, of: pages.count)) }
          whole(card)
          if pages.count > 1 { arrow(Labels.nextPage, "chevron.right", turned(1, of: pages.count)) }
        }
        let count = "Page \(at.page + 1) of \(pages.count)"
        Text(count).font(.system(size: Look.textSm)).spoken("\(card.title), \(count)")
        if pages.count >= Self.stripFrom { strip(pages.count) }
      }
    }
    .padding(Look.space4)
    .frame(minWidth: 760, idealWidth: 1100, minHeight: 560, idealHeight: 820)
    .foregroundStyle(Look.onFill)
    .background(Look.message)
    .environment(\.colorScheme, .dark)
    .focusable()
    .focusEffectDisabled()
    .focused($hasKeyboard)
    .onKeyPress(keys: [.leftArrow, .rightArrow]) { key in
      if let to = turned(key.key == .leftArrow ? -1 : 1, of: card?.handIn.pages.count ?? 0) { at = to }
      return .handled
    }
    .modifier(Swiped { if let to = turned($0, of: card?.handIn.pages.count ?? 0) { at = to } })
    .onAppear { hasKeyboard = true }
    // Its work may be taken back, or graded out of what the tab is narrowed to, meanwhile.
    .onChange(of: cards.count) { if cards.isEmpty { close() } else { at = FlipPlace(piece: 0, page: 0) } }
    // The Grader opens over it, and closing that comes back here.
    .modifier(GradesOver(model: model, isOverPages: true))
  }

  private func head(_ card: Rules.HandInCard) -> some View {
    HStack(spacing: Look.space2) {
      arrow(Labels.previousPiece, "chevron.left", at.piece > 0 ? FlipPlace(piece: at.piece - 1, page: 0) : nil)
      Text(card.title).font(.system(size: Look.textLg, weight: .bold)).lineLimit(1).accessibilityAddTraits(.isHeader)
      arrow(
        Labels.nextPiece, "chevron.right",
        at.piece + 1 < cards.count ? FlipPlace(piece: at.piece + 1, page: 0) : nil)
      Spacer()
      Button(Labels.openInGrader) { model.grade(card.id) }
      Button(Labels.close, action: close).keyboardShortcut(.cancelAction)
    }
  }

  private func turned(_ by: Int, of count: Int) -> FlipPlace? {
    let page = at.page + by
    return page >= 0 && page < count ? FlipPlace(piece: at.piece, page: page) : nil
  }

  private func arrow(_ name: String, _ sign: String, _ to: FlipPlace?) -> some View {
    Button {
      if let to { at = to }
    } label: {
      Image(systemName: sign).font(.system(size: Look.textXl)).frame(width: 36, height: 36).contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(to == nil)
    .opacity(to == nil ? 0.35 : 1)
    .help(name)
    .accessibilityLabel(name)
  }

  /// The page whole. Its small picture stands in until it is here, and the pages either side are asked for too.
  private func whole(_ card: Rules.HandInCard) -> some View {
    let pages = card.handIn.pages
    let cell = Door.Cell(classId: model.classId, studentId: studentId, assessmentId: card.id)
    func page(_ index: Int, _ size: Door.PictureSize) -> StudentPictures.Page? {
      pages.indices.contains(index) ? .init(cell: cell, id: pages[index].id, size: size) : nil
    }
    return ZStack {
      if let whole = page(at.page, .page), let small = page(at.page, .thumb) {
        switch model.pictures.picture(whole) {
        case .here(let image): Image(nsImage: image).resizable().scaledToFit()
        case .failed: Text(Labels.pictureFailed).font(.system(size: Look.textMd))
        case .opening:
          if case .here(let image) = model.pictures.picture(small) {
            Image(nsImage: image).resizable().scaledToFit()
          } else {
            ProgressView()
          }
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Page \(at.page + 1) of \(card.title)")
    .accessibilityAddTraits(.isImage)
    .task(id: at) {
      for one in [page(at.page, .thumb), page(at.page, .page), page(at.page + 1, .page), page(at.page - 1, .page)] {
        if let one { model.pictures.ask(one) }
      }
    }
  }

  private func strip(_ count: Int) -> some View {
    ScrollView(.horizontal) {
      HStack(spacing: Look.space1) {
        ForEach(0..<count, id: \.self) { page in
          Button {
            at.page = page
          } label: {
            Text("\(page + 1)")
              .frame(minWidth: 32, minHeight: 32)
              .overlay {
                if page == at.page {
                  RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.onFill, lineWidth: 2)
                }
              }
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityLabel("Page \(page + 1)")
          .accessibilityAddTraits(page == at.page ? .isSelected : [])
        }
      }
    }
    .scrollIndicators(.never)
    .fixedSize(horizontal: false, vertical: true)
  }
}
