import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// Each part as wide as its share, in its speaker's colour, and with two people how long each talks. A press plays it.
struct PartStrip: View {
  let card: Rules.RecordingCard
  let listening: Listening

  var body: some View {
    let here = listening.partAt
    VStack(alignment: .leading, spacing: Look.space2) {
      if !card.people.isEmpty {
        HStack(spacing: Look.space4) {
          ForEach(card.people) { person in
            HStack(spacing: Look.space1) {
              Circle().fill(Look.colour(person.colour)).frame(width: 8, height: 8)
              Text("\(person.name) · \(person.time)")
            }
          }
        }
        .font(.system(size: Look.textSm))
      }
      SoundShares(card.strip.map(\.share)) {
        ForEach(Array(card.strip.enumerated()), id: \.element.id) { place, part in
          Button {
            listening.play(part.id)
          } label: {
            VStack(alignment: .leading, spacing: 0) {
              Text(part.name).fontWeight(.semibold)
              Text(place == here && listening.isPlaying ? "\(part.who) · \(Labels.playing)" : part.who)
            }
            .font(.system(size: Look.textXs))
            .foregroundStyle(.black)
            .lineLimit(1)
            .padding(.horizontal, Look.space2)
            .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
            .background(fill(part), in: .rect(cornerRadius: Look.radiusSm))
            .overlay {
              if place == here { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.active, lineWidth: 2) }
            }
            .contentShape(.rect)
          }
          .buttonStyle(.bare)
          .help("\(part.name) · \(part.who)")
        }
      }
      .frame(height: 40)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.parts)
    }
  }

  private func fill(_ part: Rules.SoundStripPart) -> Color {
    switch part.stands {
    case .redone: Look.amberSoft
    case .added: Look.greenSoft
    case .same: Look.colour("#e5e5ea")
    case nil: Look.colour(part.colour)
    }
  }
}

/// Side by side, each as wide as its share.
private struct SoundShares: Layout {
  let shares: [Double]
  private static let gap = 2.0

  init(_ shares: [Double]) { self.shares = shares }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    CGSize(width: proposal.width ?? 600, height: proposal.height ?? 40)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let room = bounds.width - Self.gap * Double(max(0, subviews.count - 1))
    let all = max(0.001, shares.reduce(0, +))
    var x = bounds.minX
    for (view, share) in zip(subviews, shares) {
      let width = room * share / all
      view.place(at: CGPoint(x: x, y: bounds.minY), proposal: ProposedViewSize(width: width, height: bounds.height))
      x += width + Self.gap
    }
  }
}

/// Over a group's waveform: the part it is at, who is in it, and every part to choose from.
struct SoundPartTitle: View {
  let list: [Rules.ListedPart]
  let listening: Listening

  var body: some View {
    let here = listening.partAt
    HStack(spacing: Look.space3) {
      if list.indices.contains(here) {
        Text(list[here].title).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Text(list[here].who).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).lineLimit(1)
      }
      Spacer(minLength: 0)
      HouseMenu("All \(list.count) Parts") {
        ForEach(Array(list.enumerated()), id: \.element.id) { place, part in
          Button {
            listening.play(part.id)
          } label: {
            Text("\(Int(part.number)) · \(part.name) · \(part.time)")
            Text(place == here && listening.isPlaying ? "\(part.who) · \(Labels.playing)" : part.who)
          }
        }
      }
      .fixedSize()
    }
  }
}

/// Everyone in the group, in its own order. Nobody is ranked.
struct WhoSpoke: View {
  let card: Rules.RecordingCard
  let list: [Rules.ListedPart]
  let listening: Listening

  var body: some View {
    let here = listening.partAt
    let speaking = listening.isPlaying && list.indices.contains(here) ? list[here].speakers : []
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(Labels.whoSpoke).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      ForEach(card.people) { person in
        let isSpeaking = speaking.contains(person.id)
        HStack(spacing: Look.space3) {
          Text(person.initials)
            .font(.system(size: Look.textXs, weight: .bold))
            .foregroundStyle(Look.colour(person.colour))
            .frame(width: 28, height: 28)
            .background(Look.colour(person.soft), in: .circle)
            .accessibilityHidden(true)
          Text(person.name).lineLimit(1).help(person.name).frame(minWidth: 60, maxWidth: 160, alignment: .leading)
          GeometryReader { room in
            Capsule().fill(Look.segTrack)
              .overlay(alignment: .leading) {
                Capsule().fill(Look.colour(person.colour)).frame(width: room.size.width * person.share)
              }
          }
          .frame(height: 6)
          .accessibilityHidden(true)
          Text(isSpeaking ? "\(person.note) · \(Labels.speaking)" : person.note)
            .foregroundStyle(isSpeaking ? Look.text : Look.text2)
            .fontWeight(isSpeaking ? .semibold : .regular)
            .frame(minWidth: 110, maxWidth: 210, alignment: .trailing)
        }
        .font(.system(size: Look.textSm))
        .accessibilityElement(children: .combine)
      }
    }
    .padding(Look.space5)
    .modifier(Paper())
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.whoSpoke)
  }
}

/// The recording's sound, drawn: a click moves there. Over it, a pin for each comment, and under it the times.
struct SoundWave: View {
  let card: Rules.RecordingCard
  let shown: Rules.ListeningShown
  let rows: [Rules.GraderCard]
  let listening: Listening

  private static let height = 72.0

  var body: some View {
    GeometryReader { room in
      let width = room.size.width
      let place = { (at: Double) in width * min(1, max(0, at / max(1, card.length))) }
      ZStack(alignment: .topLeading) {
        bars(width, played: place(listening.at))
          .contentShape(.rect)
          .onTapGesture(coordinateSpace: .local) { listening.go(to: $0.x / width * card.length, plays: false) }
          .accessibilityHidden(true)
        if let loop = listening.loop, let to = loop.to {
          Rectangle().fill(Look.active.opacity(0.15)).frame(width: place(to) - place(loop.from), height: Self.height)
            .offset(x: place(loop.from)).allowsHitTesting(false)
        }
        Rectangle().fill(Look.active).frame(width: 2, height: Self.height).offset(x: place(listening.at) - 1)
          .allowsHitTesting(false)
        ForEach(shown.moments) { moment in
          PinOnWave(moment: moment, name: name(moment.rowId), listening: listening).offset(
            x: place(moment.at) - 5, y: -8)
        }
      }
    }
    .frame(height: Self.height)
    .padding(.top, Look.space2)
    GeometryReader { room in
      ForEach(card.ticks, id: \.at) { tick in
        Text(tick.words)
          .font(.system(size: Look.textXs).monospacedDigit())
          .foregroundStyle(Look.text2)
          .fixedSize()
          .frame(width: 60, alignment: tick.at == 0 ? .leading : tick.at == 1 ? .trailing : .center)
          .offset(x: tick.at * room.size.width - (tick.at == 0 ? 0 : tick.at == 1 ? 60 : 30))
      }
    }
    .frame(height: 16)
    .accessibilityHidden(true)
  }

  private func name(_ row: Door.RowId?) -> String { rows.first { $0.rowId == row }?.name ?? "" }

  private func bars(_ width: Double, played: Double) -> some View {
    Canvas { context, size in
      let step = size.width / Double(max(1, card.bars.count))
      for (place, bar) in card.bars.enumerated() {
        let tall = max(3, size.height * bar.height / 100)
        let box = CGRect(
          x: Double(place) * step, y: (size.height - tall) / 2, width: max(1, step - 2), height: tall)
        let colour = bar.colour.isEmpty ? Look.active : Look.colour(bar.colour)
        let isPlayed = box.midX <= played
        context.fill(Path(roundedRect: box, cornerRadius: 1.5), with: .color(colour.opacity(isPlayed ? 1 : 0.35)))
      }
      for part in card.parts.dropFirst() {
        let x = listening.start(of: part.id) / max(1, card.length) * size.width
        context.fill(Path(CGRect(x: x - 1, y: 0, width: 2, height: size.height)), with: .color(Look.surface))
      }
    }
    .frame(width: width, height: Self.height)
  }
}

/// A press plays from there. Rested on, it plays a few seconds of it, then goes back.
private struct PinOnWave: View {
  let moment: Rules.MomentLine
  let name: String
  let listening: Listening
  @State private var resting: Task<Void, Never>?

  var body: some View {
    Button {
      resting?.cancel()
      listening.go(to: moment.at, plays: true)
    } label: {
      Image(systemName: moment.isMark ? "circle.fill" : "mappin.circle.fill")
        .font(.system(size: moment.isMark ? 8 : 12))
        .foregroundStyle(Look.amberLine)
        .frame(width: 10, height: 14)
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .help([moment.time, name].filter { !$0.isEmpty }.joined(separator: " · "))
    .accessibilityLabel(["\(Labels.comment) at \(moment.time)", name].filter { !$0.isEmpty }.joined(separator: ", "))
    .onHover { isOver in
      resting?.cancel()
      guard isOver, let rest = listening.ways?.rest else { return }
      resting = Task {
        try? await Task.sleep(for: .milliseconds(rest))
        if !Task.isCancelled { listening.preview(moment.at) }
      }
    }
  }
}
