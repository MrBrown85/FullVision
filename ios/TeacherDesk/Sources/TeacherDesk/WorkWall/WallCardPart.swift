import SwiftUI
import TeacherKit

private typealias Labels = Rules.WorkWallLabels

/// One student's work. A press opens the Grader on it, and resting on it shows how it was scored
/// (features/work-wall/web/WallCard.tsx).
struct WallCardPart: View {
  let card: Rules.WallCard
  let wall: WorkWall
  let isScrolling: Bool
  let open: () -> Void
  @State private var isOver = false
  @State private var hover = RubricHover()
  @FocusState private var isAt: Bool

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    Button {
      hover.close()
      open()
    } label: {
      VStack(spacing: 0) {
        picture
          .frame(maxWidth: .infinity)
          .frame(height: 220)
          .background(Look.bg)
          .overlay(alignment: .bottomTrailing) { pages }
        Look.dividerMedium.frame(height: 1)
        HStack(spacing: Look.space2) {
          Text(card.name).font(.system(size: Look.textBase, weight: .semibold)).lineLimit(1).truncationMode(.tail)
            .frame(maxWidth: .infinity, alignment: .leading)
            .help(card.name)
          WorkMark(mark: card.mark, level: card.level, isToGrade: card.isToGrade, isDraft: card.isDraft)
        }
        .padding(.horizontal, Look.space3)
        .frame(minHeight: 40)
      }
      .background(Look.surface)
      .clipShape(shape)
      .overlay { shape.strokeBorder(isOver || isAt ? Look.active : Look.border, lineWidth: isOver || isAt ? 2 : 1) }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel([card.name, card.noPage, card.pages, card.mark].filter { !$0.isEmpty }.joined(separator: ", "))
    .accessibilityHint(card.isDraft ? Labels.draftTip : "")
    .focused($isAt)
    .background(RubricAnchor(hover: hover))
    .onHover { isOn in
      isOver = isOn
      // The pointer rests on a card first, so moving across them opens none.
      if isOn, !isScrolling { rest(after: .milliseconds(250)) } else { hover.close() }
    }
    .onChange(of: isAt) { if isAt { rest() } else { hover.close() } }
    .onChange(of: isScrolling) { if isScrolling { hover.close() } }
    .onDisappear { hover.close() }
  }

  private func rest(after pause: Duration = .zero) {
    hover.open(after: pause) { [wall, card] in await wall.rubric(of: card.studentId) }
  }

  /// Its first page, or what stands in for one.
  @ViewBuilder private var picture: some View {
    if let writing = card.handedIn?.writing, !writing.isEmpty {
      WritingThumb(lines: writing, name: "\(card.name)’s writing")
    } else if let first = card.handedIn?.pages.first {
      PageThumb(
        page: wall.page(first, of: card.studentId), name: "\(card.name)’s first page", pictures: wall.pictures)
    } else {
      Text(card.noPage)
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
        .multilineTextAlignment(.center)
        .padding(Look.space3)
        .frame(maxHeight: .infinity)
    }
  }

  @ViewBuilder private var pages: some View {
    if !card.pages.isEmpty {
      Text(card.pages)
        .font(.system(size: Look.textXs, weight: .semibold))
        .foregroundStyle(Look.onFill)
        .padding(.horizontal, 7)
        .padding(.vertical, 1)
        .background(Look.message, in: .capsule)
        .padding(Look.space2)
    }
  }
}
