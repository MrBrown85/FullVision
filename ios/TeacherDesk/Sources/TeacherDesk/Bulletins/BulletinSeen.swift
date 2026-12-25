import SwiftUI
import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// Under a bulletin: who has not seen it, with Remind, who has, and who gave which reaction. For the teacher alone
/// (web/SeenPanel.tsx).
struct BulletinSeen: View {
  let bulletin: Door.Bulletin
  let model: BulletinsModel
  /// Nil until the first answer.
  @State private var who: Door.WhoHasSeen?
  @State private var said: Rules.SeenShown?
  @State private var hasFailed = false
  @State private var picked: [Door.StudentId] = []
  @State private var isReminding = false
  @State private var isReminded = false

  private struct Asked: Equatable {
    let bulletin: Door.Bulletin
    let version: Int
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      if let who, let said {
        head(said.head)
        groups(who, said)
        if bulletin.reactionsOn, !who.reactions.isEmpty {
          Text(Labels.reactions).font(.system(size: Look.textSm, weight: .bold)).foregroundStyle(Look.text)
            .accessibilityAddTraits(.isHeader)
          ForEach(who.reactions, id: \.name) { given in
            SeenGroup(name: "\(given.emoji) \(given.name)", count: given.by.count) { people(given.by) }
          }
        }
        if !said.paused.isEmpty || !said.withoutCard.isEmpty {
          HStack(spacing: 10) {
            if !said.paused.isEmpty { Text(said.paused) }
            if !said.withoutCard.isEmpty { StudentPageSettings(words: said.withoutCard, classId: model.classId) }
          }
        }
      } else {
        Text(hasFailed ? Labels.seenFailed : Labels.reading)
      }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
    .padding(.vertical, Look.space4)
    .padding(.horizontal, Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
    // Asked again whenever the bulletins change.
    .task(id: Asked(bulletin: bulletin, version: model.desk.version)) { await read() }
  }

  private func read() async {
    let now = (try? await model.desk.door.whoHasSeen(model.classId, id: bulletin.id)) ?? nil
    guard !Task.isCancelled else { return }
    (who, hasFailed) = (now, now == nil)
    await say()
  }

  /// Those who have seen it since are no longer picked. A name pressed while this was asked is asked with again: the
  /// answer is without it, and would have the button remind everyone.
  private func say() async {
    let asked = picked
    guard let who, let now = try? await model.desk.door.rules.seenShown(who, picked: asked) else { return }
    guard picked == asked else { return await say() }
    (said, picked) = (now, now.picked)
  }

  private func head(_ head: Rules.SeenHead) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(
        "\(Text("\(Int(head.seen))").font(.system(size: Look.text2xl, weight: .bold)).foregroundStyle(Look.text)) of \(Int(head.all)) \(head.words)"
      )
      .font(.system(size: Look.textBase))
      SeenBar(percent: head.percent, height: 6, colour: Look.active)
    }
  }

  @ViewBuilder private func groups(_ who: Door.WhoHasSeen, _ said: Rules.SeenShown) -> some View {
    if !who.notSeen.isEmpty {
      SeenGroup(name: Labels.notSeenYet, count: who.notSeen.count) {
        Wrapping(across: 6, down: 6) {
          ForEach(who.notSeen) { one in
            let isPicked = picked.contains(one.id)
            Button {
              isReminded = false
              picked.toggle(one.id)
              Task { await say() }
            } label: {
              PersonPill(person: one, isPicked: isPicked)
            }
            .buttonStyle(.plain)
            .allowsHitTesting(said.mayPick)
            .accessibilityAddTraits(isPicked ? .isSelected : [])
          }
        }
        HStack(spacing: 10) {
          Button(said.remind, action: remind).disabled(isReminding)
          Text(isReminded ? Labels.reminded : (said.mayPick ? "\(Labels.pickNames) " : "") + Labels.goesBack)
            .spoken(isReminded ? Labels.reminded : nil)
        }
      }
    }
    if !who.seen.isEmpty { SeenGroup(name: Labels.seen, count: who.seen.count) { people(who.seen) } }
  }

  private func people(_ all: [Door.Person]) -> some View {
    Wrapping(across: 6, down: 6) { ForEach(all) { PersonPill(person: $0) } }
  }

  /// Puts it back at the top of their pages: those picked, or everyone who has not seen it.
  private func remind() {
    isReminding = true
    model.say("", of: bulletin.id)
    Task {
      let answer = try? await model.desk.door.remindOf(model.classId, id: bulletin.id, students: picked)
      isReminding = false
      guard let answer else { return }
      isReminded = answer.isDone
      if answer.isDone { picked = [] } else { model.say(answer.why, of: bulletin.id) }
      await say()
    }
  }
}

private struct SeenGroup<Inside: View>: View {
  let name: String
  let count: Int
  @ViewBuilder let inside: Inside

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 6) {
        Text(name).font(.system(size: Look.textSm, weight: .bold)).foregroundStyle(Look.text)
          .accessibilityAddTraits(.isHeader)
        Text("\(count)").font(.system(size: Look.textXs)).padding(.horizontal, 7).padding(.vertical, 1)
          .background(Look.segTrack, in: .capsule)
      }
      inside
    }
    .padding(.horizontal, 14)
    .padding(.vertical, Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.dividerSubtle) }
  }
}

private struct PersonPill: View {
  let person: Door.Person
  var isPicked = false

  var body: some View {
    HStack(spacing: 6) {
      Text(person.initials)
        .font(.system(size: 9, weight: .bold, design: .monospaced))
        .foregroundStyle(Look.onFill)
        .frame(width: 20, height: 20)
        .background(Look.colour(person.colour), in: .circle)
        .accessibilityHidden(true)
      Text(person.name).font(.system(size: Look.textSm))
    }
    .foregroundStyle(isPicked ? Look.onFill : Look.text)
    .padding(.leading, 3)
    .padding(.trailing, 10)
    .padding(.vertical, 3)
    .background(isPicked ? Look.activeFill : Look.segTrack, in: .capsule)
    .contentShape(.capsule)
    .fixedSize()
  }
}

/// The share who have seen it. The words beside it say the same.
struct SeenBar: View {
  let percent: Double
  var height: CGFloat = 4
  var colour = Look.link

  var body: some View {
    GeometryReader { room in colour.frame(width: room.size.width * percent / 100) }
      .frame(minWidth: 140)
      .frame(height: height)
      .background(Look.dividerMedium)
      .clipShape(.capsule)
      .accessibilityHidden(true)
  }
}
