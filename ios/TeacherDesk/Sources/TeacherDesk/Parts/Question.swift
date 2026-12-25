import SwiftUI

extension View {
  /// A question over the page (ui/useQuestion.tsx), written as `alert` is: its buttons close it, No is at the left and Yes
  /// at the right. Return is Yes, and No when Yes loses something. Escape is No.
  func asks<About, Answers: View, Words: View>(
    _ title: String, isPresented: Binding<Bool>, presenting about: About?,
    @ViewBuilder actions: @escaping (About) -> Answers, @ViewBuilder message: @escaping (About) -> Words
  ) -> some View {
    box(
      isPresented: Binding {
        isPresented.wrappedValue && about != nil
      } set: {
        isPresented.wrappedValue = $0
      }
    ) {
      if let about { QuestionCard(title: title, words: message(about), answers: actions(about)) }
    }
  }

  func asks<Answers: View, Words: View>(
    _ title: String, isPresented: Binding<Bool>, @ViewBuilder actions: @escaping () -> Answers,
    @ViewBuilder message: @escaping () -> Words
  ) -> some View {
    box(isPresented: isPresented) { QuestionCard(title: title, words: message(), answers: actions()) }
  }
}

private struct QuestionCard<Words: View, Answers: View>: View {
  let title: String
  let words: Words
  let answers: Answers
  @State private var hasNo = false
  @State private var keys = AnswerKeys()

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
      words
        .font(.system(size: Look.textBase))
        .lineSpacing(4)
        .foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, Look.space2)
        .padding(.bottom, Look.space5)
      AnswerRow { Group(subviews: answers) { ForEach($0) { Answer(drawn: $0, keys: keys) } } }
        .buttonStyle(AnswerStyle(keys: keys))
        .controlSize(.large)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .padding(.vertical, Look.space6)
    .padding(.horizontal, 28)
    .frame(width: 380)
    .onPreferenceChange(AnswerRoles.self) { roles in
      MainActor.assumeIsolated { hasNo = roles.contains(.cancel) }
    }
    .background {
      Group {
        Button("") { keys.enter() }.keyboardShortcut(.defaultAction)
        Button("") { keys.no?() }.keyboardShortcut(.cancelAction)
      }
      .buttonStyle(.bare).opacity(0).accessibilityHidden(true)
    }
    .boxMustAnswer(!hasNo)
    .boxShutsOutside()
  }
}

/// What each answer does, for the keys: a button's own shortcut isn't heard from inside a style.
@MainActor private final class AnswerKeys {
  var no: (() -> Void)?
  var yes: (() -> Void)?
  var danger: (() -> Void)?
  var each: [UUID: () -> Void] = [:]
  /// A second press of a double click is no answer, but one that couldn't be saved can be given again.
  private var last = Date.distantPast
  func takes() -> Bool {
    defer { last = .now }
    return Date.now.timeIntervalSince(last) > 1
  }

  /// Return never does what loses something, while there is another answer.
  func enter() { (yes ?? no ?? danger)?() }
}

private struct AnswerRoles: PreferenceKey {
  static let defaultValue: [ButtonRole] = []
  static func reduce(value: inout [ButtonRole], nextValue: () -> [ButtonRole]) { value += nextValue() }
}

/// One answer. A screen reader's press goes straight to what the page gave its button, past the style that closes the
/// question, so here it is given all that a press does.
private struct Answer: View {
  struct Which: PreferenceKey {
    static let defaultValue: UUID? = nil
    static func reduce(value: inout UUID?, nextValue: () -> UUID?) { value = value ?? nextValue() }
  }

  let drawn: Subview
  let keys: AnswerKeys
  @State private var which: UUID?

  var body: some View {
    drawn
      .onPreferenceChange(Which.self) { [$which] now in MainActor.assumeIsolated { $which.wrappedValue = now } }
      .accessibilityAction { if let which { keys.each[which]?() } }
  }
}

private struct AnswerStyle: PrimitiveButtonStyle {
  let keys: AnswerKeys

  func makeBody(configuration: Configuration) -> some View { AnswerFace(given: configuration, keys: keys) }
}

private struct AnswerFace: View {
  let given: PrimitiveButtonStyleConfiguration
  let keys: AnswerKeys
  @Environment(\.shutsBox) private var shut
  @State private var id = UUID()

  var body: some View {
    let isNo = given.role == .cancel
    let isDanger = given.role == .destructive
    let press = {
      guard keys.takes() else { return }
      given.trigger()
      shut()
    }
    Button(role: given.role, action: press) { given.label }
      .buttonStyle(isNo ? .outline : isDanger ? .danger : .main)
      .onAppear {
        if isNo { keys.no = press } else if isDanger { keys.danger = press } else { keys.yes = press }
        keys.each[id] = press
      }
      .preference(key: Answer.Which.self, value: id)
      .preference(key: AnswerRoles.self, value: given.role.map { [$0] } ?? [])
      .layoutValue(key: IsNo.self, value: isNo)
  }
}

private struct IsNo: LayoutValueKey {
  static let defaultValue = false
}

/// No first, then the others as they are written.
private struct AnswerRow: Layout {
  private func ordered(_ all: Subviews) -> [LayoutSubview] {
    all.filter { $0[IsNo.self] } + all.filter { !$0[IsNo.self] }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let sizes = subviews.map { $0.sizeThatFits(.unspecified) }
    let gaps = Look.space2 * CGFloat(max(0, sizes.count - 1))
    return CGSize(width: sizes.map(\.width).reduce(gaps, +), height: sizes.map(\.height).max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    var x = bounds.minX
    for one in ordered(subviews) {
      one.place(at: CGPoint(x: x, y: bounds.midY), anchor: .leading, proposal: .unspecified)
      x += one.sizeThatFits(.unspecified).width + Look.space2
    }
  }
}
