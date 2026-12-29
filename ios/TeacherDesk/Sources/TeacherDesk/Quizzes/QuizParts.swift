import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// A small thing to do on an answer or a row (web/Links.module.css, `link`).
struct QuizAct: View {
  let words: String
  let symbol: String
  /// What it is about, to a screen reader.
  var spoken = ""
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      Label(words, systemImage: symbol).labelStyle(.titleAndIcon)
        .font(.system(size: Look.textSm, weight: .medium))
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .foregroundStyle(Look.link)
    .pointerStyle(.link)
    .fixedSize()
    .accessibilityLabel(spoken.isEmpty ? words : "\(words), \(spoken)")
  }
}

/// Beside a name or an answer: what it is, not something to press.
struct QuizTag: View {
  let words: String
  var ink = Look.text
  var fill = Look.surface2

  var body: some View {
    Text(words)
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(ink)
      .lineLimit(1)
      .padding(.horizontal, 6)
      .padding(.vertical, 2)
      .background(fill, in: .rect(cornerRadius: 6))
      .fixedSize()
  }
}

/// What was done, with the way back where there is one (web/Done.tsx).
struct QuizDone: View {
  let words: String
  var undo: (() -> Void)?

  var body: some View {
    HStack(spacing: Look.space2) {
      Text(words)
      if let undo {
        Button(Shared.undo, systemImage: "arrow.uturn.backward", action: undo)
          .buttonStyle(.bare).foregroundStyle(Look.link).fontWeight(.semibold)
      }
    }
    .font(.system(size: Look.textSm))
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space1)
    .background(Look.surface2, in: .rect(cornerRadius: Look.radiusSm))
  }
}

/// How an answer is marked: its sign, and its name to a screen reader (web/Sign.tsx).
struct QuizSign: View {
  let sign: String
  let name: String
  let result: Door.AnswerResult
  let level: Double

  var body: some View {
    Text(sign)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(Look.onMark)
      .frame(width: 20, height: 20)
      .background(fill, in: .circle)
      .accessibilityLabel(name)
  }

  private var fill: Color {
    switch result {
    case .right: Look.mark3
    case .partly: Look.mark2
    case .wrong: Look.mark1
    case .level: Look.mark(level)
    case .waiting, .out: Look.text3
    }
  }
}

/// Four levels to press: filled once saved, and with a dashed edge while only suggested, so one is never taken for the
/// other (web/Levels.tsx).
struct QuizLevels: View {
  let label: String
  let buttons: [Rules.QuizLevelButton]
  /// The level suggested was stepped, which a dot marks.
  var isStepped = false
  let pick: (Int) -> Void

  var body: some View {
    HStack(spacing: 2) { ForEach(buttons, id: \.level, content: button) }
      .padding(2)
      .background(Look.segTrack, in: .rect(cornerRadius: 10))
      .frame(maxWidth: 520)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(label)
  }

  private func button(_ button: Rules.QuizLevelButton) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    let level = Double(button.level)
    return Button {
      if !RepeatPress.isNow { pick(button.level) }
    } label: {
      Text(button.name)
        .fontWeight(button.state == .off ? .medium : button.state == .saved ? .bold : .semibold)
        .foregroundStyle(
          button.state == .off ? Look.text : button.state == .saved ? Look.onMark : Look.markWords(level)
        )
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .padding(.horizontal, Look.space1)
        .frame(maxWidth: .infinity, minHeight: 44)
        .background {
          switch button.state {
          case .off: Color.clear
          case .saved: shape.fill(Look.mark(level))
          case .suggested:
            shape.fill(Look.surface)
              .overlay { shape.strokeBorder(Look.markWords(level), style: .init(lineWidth: 1.5, dash: [4, 3])) }
              .overlay(alignment: .topTrailing) {
                if isStepped { Circle().fill(Look.markWords(level)).frame(width: 7, height: 7).padding(4) }
              }
          }
        }
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityLabel(button.state == .suggested ? "\(button.name), \(Shared.suggested)" : button.name)
    .accessibilityAddTraits(button.state == .saved ? .isSelected : [])
  }
}

/// Points by half a point, or typed. Dashed until it has some. Return goes to the next box still empty
/// (web/PointsBox.tsx).
struct QuizPoints: View {
  let points: Rules.QuizPointsBox
  let number: Double
  let box: QuizBox
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding
  let step: (Double) -> Void
  var next: () -> Void = {}

  var body: some View {
    HStack(spacing: 2) {
      stepper("−", Labels.halfLess, -1).disabled(!points.canLess)
      TextField(points.label, text: model.boxes.binding(to: box, saved: points.text), prompt: Text(verbatim: ""))
        .modifier(QuizNumber(isDashed: points.text.isEmpty, wide: 48))
        .focused(at, equals: box)
        .onSubmit {
          model.boxes.leave(box)
          next()
        }
        .onChange(of: at.wrappedValue) { was, _ in if was == box { model.boxes.leave(box) } }
        .onDisappear { model.boxes.leave(box) }
      Text("/ \(points.worth.formatted())").font(.system(size: Look.textSm)).monospacedDigit()
        .padding(.horizontal, Look.space1)
      stepper("+", Labels.halfMore, 1).disabled(!points.canMore)
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: 10))
    .fixedSize()
    .accessibilityElement(children: .contain)
    .accessibilityLabel(points.label)
  }

  private func stepper(_ sign: String, _ words: String, _ by: Double) -> some View {
    Button {
      step(by)
    } label: {
      Text(sign).font(.system(size: Look.textMd, weight: .semibold)).frame(width: 40, height: 40).contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityLabel("\(words) for Question \(Int(number))")
  }
}

/// A box for a number, dashed while nothing is saved in it.
struct QuizNumber: ViewModifier {
  let isDashed: Bool
  let wide: CGFloat

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: 7)
    content
      .textFieldStyle(.plain)
      .labelsHidden()
      .multilineTextAlignment(.center)
      .fontWeight(.bold)
      .monospacedDigit()
      .frame(width: wide, height: 40)
      .background(Look.surface, in: shape)
      .overlay {
        shape.strokeBorder(
          isDashed ? Look.active : Look.dividerMedium,
          style: .init(lineWidth: isDashed ? 1.5 : 1, dash: isDashed ? [4, 3] : []))
      }
  }
}

/// A comment, and who sees it: the student, unless it is switched to Only Me. It saves half a second after the last key,
/// and when it is left (web/NoteBox.tsx).
struct QuizNote: View {
  let label: String
  let text: String
  let isOnlyMe: Bool
  /// The box as it is keyed for either choice of who sees it.
  let box: (Bool) -> QuizBox
  let model: QuizModel
  let at: FocusState<QuizBox?>.Binding
  let save: (String, Bool) -> Void
  /// Who will see one not written yet.
  @State private var picked: Bool?

  private static let rest = Duration.milliseconds(500)

  private var onlyMe: Bool { picked ?? isOnlyMe }

  var body: some View {
    let box = box(onlyMe)
    let now = model.boxes.text(in: box, saved: text)
    VStack(alignment: .leading, spacing: Look.space2) {
      TextField(label, text: model.boxes.binding(to: box, saved: text), prompt: Text(verbatim: ""), axis: .vertical)
        .labelsHidden()
        .lineLimit(2...8)
        .textFieldStyle(.house)
        .focused(at, equals: box)
        .onChange(of: at.wrappedValue) { was, _ in if was == box { model.boxes.leave(box) } }
        .onChange(of: now) { _, to in
          guard let most = model.page.map({ Int($0.longestNote) }), to.count > most else { return }
          model.boxes.binding(to: box, saved: text).wrappedValue = String(to.prefix(most))
        }
        .task(id: now) {
          try? await Task.sleep(for: Self.rest)
          if !Task.isCancelled { model.boxes.leave(box) }
        }
        .onDisappear { model.boxes.leave(box) }
      Segments(
        Labels.commentSeenBy,
        selection: Binding {
          onlyMe
        } set: { isMe in
          let words = now
          model.boxes.putBack(box)
          picked = isMe
          if !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { save(words, isMe) }
        }
      ) {
        Text(Labels.forTheStudent).tag(false)
        Text(Labels.onlyMe).tag(true)
      }
      .labelsHidden()
      .fixedSize()
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A question's picture, which opens large. One that didn't load is asked for again (web/Picture.tsx).
struct QuizPicture: View {
  let classId: Door.ClassId
  let assessmentId: Door.AssessmentId?
  let id: Door.PictureId
  /// As it is being written. Without it, what is saved.
  var description: String?
  @Environment(Desk.self) private var desk
  @State private var image: NSImage?
  @State private var words = ""
  @State private var hasFailed = false
  @State private var isLarge = false

  var body: some View {
    ZStack(alignment: .leading) {
      if let image {
        VStack(alignment: .leading, spacing: Look.space1) {
          Image(nsImage: image).resizable().scaledToFit()
            .frame(maxWidth: min(420, image.size.width), maxHeight: 260, alignment: .leading)
            .clipShape(.rect(cornerRadius: Look.radiusSm))
            .accessibilityLabel(said)
          QuizAct(words: Labels.viewFull, symbol: "arrow.up.left.and.arrow.down.right") { isLarge = true }
        }
        .box(isPresented: $isLarge) { large(image) }
      } else if hasFailed {
        Text(Labels.pictureNotLoaded)
      } else {
        ProgressView().controlSize(.small)
      }
    }
    .task(id: id) { await load() }
  }

  private var said: String { description ?? words }

  private func load() async {
    (image, hasFailed) = (nil, false)
    while !Task.isCancelled, image == nil {
      words = ((try? await desk.door.pictureDescription(classId, id: id)) ?? nil) ?? ""
      if let found = await Self.read(id, classId, assessmentId, desk.door) { return image = found }
      if Task.isCancelled { return }
      hasFailed = true
      try? await Task.sleep(for: .seconds(30))
    }
  }

  /// One held here is the door's. One on the server is at a signed address of its own.
  static func read(
    _ id: Door.PictureId, _ classId: Door.ClassId, _ assessmentId: Door.AssessmentId?, _ door: Door
  ) async -> NSImage? {
    guard let address = (try? await door.pictureAddress(classId, assessmentId: assessmentId, id: id)) ?? nil else {
      return nil
    }
    if let here = door.picture(address) { return NSImage(data: here) }
    return await door.fetch(address).flatMap { NSImage(data: $0) }
  }

  private func large(_ image: NSImage) -> some View {
    VStack(spacing: Look.space3) {
      Image(nsImage: image).resizable().scaledToFit()
        .frame(maxWidth: min(1100, image.size.width), maxHeight: min(760, image.size.height))
        .accessibilityLabel(said)
      if !said.isEmpty { Text(said).fixedSize(horizontal: false, vertical: true) }
      Button(Labels.close) { isLarge = false }.keyboardShortcut(.cancelAction)
    }
    .padding(Look.space5)
    .frame(minWidth: 420)
  }
}

extension View {
  /// The thin line under one part of the quiz's page.
  func quizRuled() -> some View {
    frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
  }
}

extension Look {
  /// How a quiz's rows glide to a new place, which has a curve of its own (features/quizzes/web/useGlide.ts).
  static let quizRows = Animation.timingCurve(0.2, 0, 0, 1, duration: motionBase)
}
