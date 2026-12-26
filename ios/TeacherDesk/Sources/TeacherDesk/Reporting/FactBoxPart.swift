import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// One part of the comment: the facts FullVision has for it, and what the comment says of each
/// (features/reporting/web/FactBox.tsx).
struct FactBox: View {
  let box: Rules.BoxDrawn
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  @State private var isWriting = false

  var body: some View {
    let isPicked = model.visit.picked == box.key
    VStack(spacing: 0) {
      BoxHead(box: box) { model.toggle(box.key) }
      if box.isOpen { inside.padding(.horizontal, Look.space4).padding(.bottom, 2) }
    }
    .modifier(Paper())
    .overlay {
      RoundedRectangle(cornerRadius: Look.radius).stroke(box.key.colour.opacity(isPicked ? 0.55 : 0), lineWidth: 2)
        .allowsHitTesting(false)
        .animation(Look.easeOut(Look.durationMicro), value: isPicked)
    }
    .simultaneousGesture(TapGesture().onEnded { model.pick(box.key) })
    .accessibilityElement(children: .contain)
    .accessibilityLabel(box.name)
  }

  @ViewBuilder private var inside: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(box.required, id: \.step) { RequiredPartRow(part: $0, box: box.key, writing: writing, model: model) }
      SentenceList(lines: box.loose, id: "loose:\(box.key)", group: "", writing: writing, model: model)
      if box.key == .observations { ObservationsPart(writing: writing, model: model) }
      if box.isTitled { PartTitle(Labels.inTheComment, size: Look.textMd, level: .h3).padding(.vertical, 2) }
      ForEach(box.facts) { fact in
        FactRow(fact: fact, box: box, writing: writing, model: model) { isWriting = true }
      }
      if isWriting {
        WriteBox { text in
          model.press { try await $0.sentenceWritten($1, box: box.key, typed: text, step: "") }
        } close: {
          isWriting = false
        }
      }
      foot
    }
  }

  @ViewBuilder private var foot: some View {
    let hasFoot =
      box.canWrite || !box.allPieces.isEmpty || !box.allSkills.isEmpty || !box.browse.isEmpty || box.key == .voice
    if hasFoot {
      Look.dividerSubtle.frame(height: 1)
      Wrapping(across: 14, down: Look.space1) {
        if !box.allPieces.isEmpty { GoButton(box.allPieces) { model.visit.showsAll.toggle() } }
        if let piece = box.piece {
          GoButton(Labels.openInGrader) { model.grade(piece.id) }
          if !piece.hasNote { GoButton(Labels.addNote) { model.grade(piece.id) } }
        }
        if !box.allSkills.isEmpty { GoButton(box.allSkills) { model.visit.panel = .skills } }
        if !box.sayHabits.isEmpty {
          GoButton(box.sayHabits) {
            model.press { try await $0.factSaid($1, asked: Rules.SayThis(box: .habits, fact: "")) }
          }
        }
        if box.key == .voice {
          GoButton(Labels.questionnaires) {
            model.desk.place = .classSettings(model.classId, tab: "questionnaires")
          }
          .help(Labels.questionnairesTip)
        }
        if box.canWrite { GoButton(Labels.writeOwn) { isWriting = true } }
        if !box.browse.isEmpty, let part = box.bankPart { GoButton(box.browse) { model.openBank(on: part) } }
      }
      .font(.system(size: Look.textBase))
      .padding(.top, 5)
      .padding(.bottom, 7)
    }
  }
}

/// A box's name, its main fact and how much of it is in the comment. A press opens or closes it.
private struct BoxHead: View {
  let box: Rules.BoxDrawn
  let toggle: () -> Void
  @State private var isOver = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    Button(action: toggle) {
      HStack(spacing: 10) {
        Drawing(box.key)
          .foregroundStyle(Look.onFill)
          .frame(width: 22, height: 22)
          .background(box.key.colour, in: .rect(cornerRadius: 6))
        Text(box.name).font(.system(size: Look.textMd, weight: .semibold)).fixedSize()
        Spacer(minLength: 0)
        if box.key == .observations { WordChip(Labels.onlyYou, tip: Labels.onlyYouTip) }
        if !box.head.isEmpty {
          Text(box.head).font(.system(size: Look.textBase, weight: .semibold)).lineLimit(1).truncationMode(.tail)
            .modifier(AtMost(width: 260))
        }
        if !box.said.isEmpty { WordChip(box.said, .own) }
        Drawing.opens
          .rotationEffect(.degrees(box.isOpen ? 180 : 0))
          .animation(isStill ? nil : Look.motionEase(0.2), value: box.isOpen)
          .frame(width: 28, height: 28)
          .background(Look.controlFill, in: .circle)
      }
      .padding(.horizontal, Look.space4)
      .padding(.vertical, Look.space2)
      .frame(minHeight: 44)
      .background(isOver ? Look.overlayHover : .clear, in: .rect(cornerRadius: Look.radius))
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
    .accessibilityHeading(.h2)
    .accessibilityValue(box.isOpen ? "expanded" : "collapsed")
  }
}

/// As wide as its words are, up to `width`. `frame(maxWidth:)` takes all of it.
private struct AtMost: ViewModifier {
  let width: CGFloat

  func body(content: Content) -> some View { Room(width: width) { content } }

  private struct Room: Layout {
    let width: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
      subviews.first?.sizeThatFits(ProposedViewSize(width: min(proposal.width ?? width, width), height: nil)) ?? .zero
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
      subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
  }
}

/// "Write a sentence". What is typed isn't in the comment until Return or Add.
struct WriteBox<Extra: View>: View {
  var addName = Labels.add
  let add: (String) -> Void
  let close: () -> Void
  @ViewBuilder var extra: Extra
  @State private var text = ""
  @FocusState private var hasKeyboard: Bool

  init(
    addName: String = Labels.add, @ViewBuilder extra: () -> Extra = { EmptyView() }, add: @escaping (String) -> Void,
    close: @escaping () -> Void
  ) {
    (self.addName, self.extra, self.add, self.close) = (addName, extra(), add, close)
  }

  private var isBlank: Bool { text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  var body: some View {
    HStack(spacing: Look.space2) {
      TextField(Labels.writeSentence, text: $text)
        .textFieldStyle(.house)
        .focused($hasKeyboard)
        .onSubmit(save)
        .accessibilityLabel(Labels.yourSentence)
      extra
      Button(Shared.cancel, action: close)
      Button(addName, action: save).buttonStyle(.main).disabled(isBlank)
    }
    .padding(.top, Look.space1)
    .padding(.bottom, Look.space2)
    .onExitCommand(perform: close)
    .onAppear { hasKeyboard = true }
  }

  private func save() {
    guard !isBlank else { return }
    add(text)
    close()
  }
}
