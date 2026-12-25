import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// Sheets behind the top one: each reaches 2 points further.
private struct Layers: View {
  let count: Int
  var fill = Look.surface
  var edge = Look.dividerHeavy

  var body: some View {
    ForEach((0..<max(0, count)).reversed(), id: \.self) { layer in
      let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
      shape.fill(fill).overlay { shape.strokeBorder(edge) }
        .offset(x: CGFloat(layer + 1) * 2, y: CGFloat(layer + 1) * 2)
    }
  }
}

/// The number on a card's corner.
private struct CountBadge: View {
  let count: Double
  var fill = Look.activeFill
  var ink = Look.onFill

  var body: some View {
    Text("\(Int(count))")
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(ink)
      .padding(.horizontal, Look.space1)
      .frame(minWidth: 24, minHeight: 24)
      .background(fill, in: .capsule)
      .background { Capsule().inset(by: -2).fill(Look.surface) }
      .fixedSize()
      .offset(x: 12, y: -12)
  }
}

/// A sheet of paper with an edge, darker under the pointer.
struct SheetEdge: ViewModifier {
  let isOver: Bool

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
    content
      .background(Look.surface)
      .clipShape(shape)
      .overlay { shape.strokeBorder(isOver ? Look.text3 : Look.dividerHeavy) }
      .shadow(color: .black.opacity(0.06), radius: 1.5, y: 1)
  }
}

/// One assessment's work to grade. A press spreads it open, or opens a quiz's results.
struct StackCard: View {
  let says: Rules.StackShown
  let size: CardSize
  let row: RowModel
  @State private var isOver = false

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Button(action: press) { face }
        .buttonStyle(.plain)
        .lands(row.closed == says.assessmentId ? 1 : 0, press: press)
        .onHover { isOver = $0 }
        .accessibilityLabel(says.spoken)
      foot
    }
    .frame(width: size.width)
  }

  private func press() {
    if says.isQuiz { row.page.openQuiz(says.assessmentId) } else { row.open(says.assessmentId) }
  }

  private var face: some View {
    ZStack {
      Layers(count: Int(says.behind))
      WorkFace(
        assessmentId: says.assessmentId, sheet: says.sheet, name: says.name, isQuiz: says.isQuiz, pictures: row.pictures
      )
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .modifier(SheetEdge(isOver: isOver))
      .overlay(alignment: .bottomLeading) { if says.isLate { late } }
    }
    .frame(width: size.width, height: size.page)
    .overlay(alignment: .topTrailing) { CountBadge(count: says.count) }
    .contentShape(.rect)
  }

  private var late: some View {
    Text(Labels.late)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(Look.score2Text)
      .padding(.horizontal, Look.space2)
      .frame(height: 24)
      .background(Look.late.opacity(0.16), in: .capsule)
      .background(Look.surface, in: .capsule)
      .overlay { Capsule().strokeBorder(Look.late.opacity(0.55)) }
      .padding(Look.space2)
  }

  private var foot: some View {
    HStack(alignment: .top, spacing: Look.space2) {
      if says.isNew {
        Circle().fill(Look.activeFill).frame(width: 8, height: 8).padding(.top, Look.space1)
          .accessibilityLabel(Labels.newWork)
      }
      VStack(alignment: .leading, spacing: 0) {
        CardTitle(title: says.title, lines: says.under.isEmpty ? 2 : 1) {
          if says.isQuiz { row.page.openAssignment(says.assessmentId) } else { row.page.openWall(says.assessmentId) }
        }
        if !says.under.isEmpty {
          Text(says.under).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.link).lineLimit(1)
        }
      }
    }
    .frame(height: 32, alignment: .top)
  }
}

/// An assessment's title, which opens its Work Wall.
private struct CardTitle: View {
  let title: String
  var lines = 2
  let go: () -> Void

  var body: some View {
    Button(action: go) { UnderlinedWords(words: title, lines: lines).multilineTextAlignment(.leading) }
      .buttonStyle(.plain)
      .accessibilityAddTraits(.isLink)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.text)
      .pointerStyle(.link)
      .help(title)
  }
}

/// Graded, and face down: Return gives them to the students.
struct PileCard: View {
  let says: Rules.PileShown
  let size: CardSize
  let isSolid: Bool
  let page: DashboardModel

  var body: some View {
    let edge = Look.score3.opacity(0.35)
    VStack(alignment: .leading, spacing: Look.space2) {
      ZStack {
        Layers(count: 2, fill: Look.okBg, edge: edge)
        RoundedRectangle(cornerRadius: Look.radiusXs).fill(Look.surface)
        RoundedRectangle(cornerRadius: Look.radiusXs).fill(Look.okBg)
          .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(edge) }
        Image(systemName: "checkmark").font(.system(size: 34, weight: .semibold)).foregroundStyle(Look.score3)
      }
      .frame(width: size.width, height: size.page)
      .overlay(alignment: .topTrailing) {
        CountBadge(count: says.toReturn, fill: Look.score3Dark, ink: Look.onMark)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(says.spoken)
      CardTitle(title: says.title) { page.openWall(says.assessmentId) }.frame(height: 32, alignment: .top)
      ReturnButton(words: says.returnWords, isSolid: isSolid) { page.giveBack(says.assessmentId) }
    }
    .frame(width: size.width, alignment: .leading)
  }
}

/// Groups that students made themselves, waiting for an OK.
struct GroupsCard: View {
  let says: Rules.GroupsShown
  let size: CardSize
  let page: DashboardModel
  @State private var isOver = false

  var body: some View {
    let go = { page.openAsking(says.assessmentId) }
    VStack(alignment: .leading, spacing: Look.space2) {
      Button(action: go) {
        ZStack {
          Layers(count: Int(min(2, says.count)))
          asking.frame(maxWidth: .infinity, maxHeight: .infinity).modifier(SheetEdge(isOver: isOver))
        }
        .frame(width: size.width, height: size.page)
        .overlay(alignment: .topTrailing) { CountBadge(count: says.count) }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .onHover { isOver = $0 }
      .accessibilityLabel(says.spoken)
      Way(says.words, go: go).frame(height: 32, alignment: .top)
    }
    .frame(width: size.width, alignment: .leading)
  }

  private var asking: some View {
    VStack(spacing: Look.space1) {
      HStack(spacing: -6) {
        ForEach(Array(says.members.enumerated()), id: \.offset) { member in
          Text(member.element.initials)
            .fontWeight(.bold)
            .foregroundStyle(Look.onFill)
            .frame(width: 28, height: 28)
            .background(Look.colour(member.element.colour), in: .circle)
            .overlay { Circle().stroke(Look.surface, lineWidth: 2) }
        }
      }
      Text(Labels.askingTogether).fontWeight(.bold)
      Text(says.title).lineLimit(1)
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(Look.text)
    .multilineTextAlignment(.center)
    .padding(Look.space1)
  }
}

/// Due next, and taking work: how many are in.
struct UpcomingCard: View {
  let says: Rules.UpcomingShown
  let size: CardSize
  let page: DashboardModel
  @State private var isOver = false

  var body: some View {
    Button {
      page.openAssignment(says.assessmentId)
    } label: {
      VStack(alignment: .leading, spacing: Look.space2) {
        VStack(spacing: Look.space2) {
          Text(says.isIn).font(.system(size: Look.textMd, weight: .bold)).lineLimit(1).minimumScaleFactor(0.8)
          Capsule().fill(Look.surface2).frame(width: 64, height: 4).overlay(alignment: .leading) {
            Capsule().fill(Look.text2).frame(width: 64 * says.fill / 100)
          }
        }
        .padding(Look.space3)
        .frame(width: size.width, height: size.page)
        .background(isOver ? Look.bgSecondary : Look.bg, in: .rect(cornerRadius: Look.radiusXs))
        .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.surface2) }
        VStack(alignment: .leading, spacing: 0) {
          Text(says.title).fontWeight(.semibold)
          Text(says.due).foregroundStyle(Look.text2)
        }
        .font(.system(size: Look.textSm))
        .lineLimit(1)
        .frame(height: 32, alignment: .top)
      }
      .foregroundStyle(Look.text)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .pointerStyle(.link)
    .onHover { isOver = $0 }
    .frame(width: size.width)
    .accessibilityLabel(says.spoken)
  }
}
