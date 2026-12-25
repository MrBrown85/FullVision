import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// Every card that fits whole, in order: groups asking, the stacks, the piles to return, then what is due next. With a
/// stack spread open the others stand beside it, smaller (features/dashboard/web/Stacks.tsx).
struct StacksPart: View {
  let inbox: Rules.InboxShown
  let fit: Rules.StacksFit
  let height: CGFloat
  let row: RowModel
  @Environment(\.accessibilityReduceMotion) private var isStill
  @Namespace private var cards

  /// Room over the cards for the count on a card's corner.
  static let band: CGFloat = 24
  private static let small = CardSize(width: 96, page: 108)

  private enum Unit: Hashable {
    case groups(Rules.GroupsShown)
    case stack(Rules.StackShown)
    case pile(Rules.PileShown)

    var id: String {
      switch self {
      case .groups(let groups): "g" + groups.assessmentId.rawValue
      case .stack(let stack): stack.assessmentId.rawValue
      case .pile(let pile): "p" + pile.assessmentId.rawValue
      }
    }
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      if inbox.open == nil { all } else { spread }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .animation(Look.easeOut(0.2), value: inbox.open)
  }

  private var all: some View {
    let view = inbox.view
    let units = view.groups.map(Unit.groups) + view.stacks.map(Unit.stack) + view.piles.map(Unit.pile)
    let shown = Array(units.prefix(Int(inbox.cards)))
    let (columns, size) = (max(1, Int(fit.columns)), CardSize(width: fit.cardWidth, page: fit.pageHeight))
    return VStack(alignment: .leading, spacing: Self.band) {
      ForEach(Array(stride(from: 0, to: max(1, shown.count), by: columns)), id: \.self) { start in
        HStack(alignment: .top, spacing: fit.gap) {
          ForEach(shown[start..<min(shown.count, start + columns)], id: \.id) { card($0, size) }
          if start == 0, fit.upcoming > 0 { coming(size) }
        }
      }
    }
    .padding(.top, Self.band)
  }

  @ViewBuilder private func card(_ unit: Unit, _ size: CardSize) -> some View {
    Group {
      switch unit {
      case .groups(let says): GroupsCard(says: says, size: size, page: row.page)
      case .stack(let says): StackCard(says: says, size: size, row: row)
      case .pile(let says): PileCard(says: says, size: size, isSolid: !inbox.view.stacks.isEmpty, page: row.page)
      }
    }
    .modifier(Moves(id: unit.id, in: cards, isStill: isStill))
  }

  /// Behind a thin line. Pale and solid: dashed means a place to drop files.
  private func coming(_ size: CardSize) -> some View {
    HStack(alignment: .top, spacing: fit.gap) {
      Look.dividerMedium.frame(width: 1, height: Self.band + size.page + 40).padding(.top, -Self.band)
      ForEach(inbox.view.upcoming.prefix(Int(fit.upcoming)), id: \.assessmentId) { says in
        UpcomingCard(says: says, size: size, page: row.page)
      }
    }
    .overlay(alignment: .topLeading) {
      Text(Labels.comingUp)
        .font(.system(size: Look.textXs, weight: .semibold))
        .foregroundStyle(Look.text2)
        .fixedSize()
        .offset(x: fit.gap + 1, y: -Self.band)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.comingUp)
  }

  /// One spread where it stood, in view whole.
  private var spread: some View {
    ScrollViewReader { scroll in
      ScrollView(.horizontal) {
        HStack(alignment: .top, spacing: Look.space5) {
          ForEach(inbox.view.stacks, id: \.assessmentId) { says in
            if says.assessmentId == inbox.open, let opened = inbox.opened {
              OpenStack(says: says, opened: opened, height: height, row: row)
                .modifier(
                  Moves(
                    id: says.assessmentId.rawValue, in: cards, isStill: isStill,
                    arriving: .modifier(active: Spread(share: 0), identity: Spread(share: 1)))
                )
                .id(says.assessmentId)
            } else {
              card(.stack(says), Self.small).padding(.top, 44)
            }
          }
          if !inbox.view.piles.isEmpty {
            HStack(alignment: .top, spacing: Look.space4) {
              ForEach(inbox.view.piles, id: \.assessmentId) { card(.pile($0), Self.small) }
            }
            .padding(Look.space4)
            .background(Look.okBg, in: .rect(cornerRadius: Look.radius))
          }
        }
        .padding(EdgeInsets(top: Look.space3, leading: Look.space1, bottom: 0, trailing: Look.space4))
      }
      .onChange(of: inbox.open, initial: true) {
        if let open = inbox.open { scroll.scrollTo(open, anchor: .leading) }
      }
    }
  }
}

/// How wide a card is, and how tall the page on it.
struct CardSize {
  let width: CGFloat
  let page: CGFloat
}

/// A card glides from where it was to where it is. With Reduce Motion it is there at once, and fades up.
private struct Moves: ViewModifier {
  let id: String
  let space: Namespace.ID
  let isStill: Bool
  let arriving: AnyTransition

  init(id: String, in space: Namespace.ID, isStill: Bool, arriving: AnyTransition = .opacity) {
    (self.id, self.space, self.isStill, self.arriving) = (id, space, isStill, arriving)
  }

  func body(content: Content) -> some View {
    if isStill {
      content.transition(.opacity)
    } else {
      content.matchedGeometryEffect(id: id, in: space, properties: .position).transition(arriving)
    }
  }
}

/// A stack opens out from its own edge.
private struct Spread: ViewModifier {
  let share: CGFloat

  func body(content: Content) -> some View {
    content.mask(alignment: .leading) {
      // Its shadow and the count on its corner are past its edges.
      GeometryReader { room in
        Rectangle().frame(width: (room.size.width + 40) * share, height: room.size.height + 40).offset(x: -20, y: -20)
      }
    }
  }
}
