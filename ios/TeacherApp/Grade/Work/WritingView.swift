import FullVisionKit
import SwiftUI
import TeacherKit

/// A student's writing to read, with the teacher's comments on it: select words and choose Comment. Each comment is
/// numbered, tinted where it is and written out under the writing.
struct WritingView: View {
  /// A comment being written: `id` is nil for a new one.
  struct Comment: Identifiable, Equatable {
    let pin: Door.PinId?
    let place: Range<Int>
    let text: String
    var id: String { pin?.rawValue ?? "new \(place)" }
  }

  let page: GradePage
  let id: Door.HandInId
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading
  @State private var loaded: Rules.PhoneWriting?
  @State private var failed = false
  @State private var open: Comment?

  var body: some View {
    GeometryReader { box in
      ScrollView {
        if let loaded {
          content(loaded, width: box.size.width - 64)
        } else if failed {
          DidNotLoad(title: "The writing didn’t load") { await read() }
        } else {
          ProgressView("Opening the writing…").frame(maxWidth: .infinity).padding(40)
        }
      }
    }
    .task(id: teacher.version) { await read() }
    .sheet(item: $open) { comment in
      if let loaded {
        CommentSheet(
          title: "Comment \(number(of: comment, in: loaded))", comment: comment,
          quote: map(loaded).quote(comment.place), bank: { await bank() }, save: { await save(comment, $0) })
      }
    }
  }

  private func content(_ loaded: Rules.PhoneWriting, width: CGFloat) -> some View {
    let map = map(loaded)
    return VStack(alignment: .leading, spacing: 16) {
      Card {
        CommentedText(
          text: RichText.string(WritingBody(loaded.writing), width: width),
          marks: loaded.pins.map { map.shown($0.place) }, takesComments: loaded.takesPins
        ) { picked in
          guard let at = map.plain(picked) else { return }
          open = Comment(pin: nil, place: at, text: "")
        }
      }
      if loaded.pins.isEmpty, loaded.takesPins {
        Text("Select words in the writing, then choose Comment.").font(.subheadline).foregroundStyle(Color.ink2)
      }
      ForEach(Array(loaded.pins.enumerated()), id: \.element.id) { at, pin in
        Button {
          open = Comment(pin: pin.id, place: pin.place, text: pin.text)
        } label: {
          HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text("\(at + 1)").font(.footnote.bold()).foregroundStyle(.white).frame(minWidth: 24, minHeight: 24)
              .background(Color.action, in: .rect(cornerRadius: 6))
            VStack(alignment: .leading, spacing: 4) {
              Text("“\(map.quote(pin.place))”").font(.subheadline).foregroundStyle(Color.ink2)
                .lineLimit(2)
              Text(pin.text).foregroundStyle(Color.ink)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
          }
          .padding(12)
          .background(.white, in: .rect(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityHint("Edits the comment")
      }
    }
    .padding(16)
  }

  private func map(_ loaded: Rules.PhoneWriting) -> WritingMap {
    WritingMap(WritingBody(loaded.writing), plain: loaded.writing.words)
  }

  private func number(of comment: Comment, in loaded: Rules.PhoneWriting) -> Int {
    let place = (comment.place.lowerBound, comment.place.upperBound)
    return loaded.pins.filter { $0.id != comment.pin && ($0.place.lowerBound, $0.place.upperBound) < place }.count + 1
  }

  private func read() async {
    guard let cell = grading.cell(page) else { return }
    loaded = (try? await grading.rules.phoneWritingOpened(cell, id: id)) ?? loaded
    failed = loaded == nil
  }

  /// Every comment the rubric keeps, the most used first.
  private func bank() async -> [BankComment]? {
    guard let cell = grading.cell(page), let all = try? await grading.rules.wholeBank(cell) else { return nil }
    return all.map { BankComment(text: $0.text, label: "", tone: 0) }
  }

  private func save(_ comment: Comment, _ text: String) async -> Bool {
    let typed = Rules.PhonePinTyped(
      id: comment.pin, start: Double(comment.place.lowerBound), end: Double(comment.place.upperBound), text: text)
    let new = Door.PinId(rawValue: "c" + UUID().uuidString.lowercased().prefix(12))
    return (try? await grading.rules.phonePinLeft(id, pin: typed, newId: new)) != nil
  }
}

extension Door.Pin {
  /// Where it is in the writing's words.
  var place: Range<Int> { Int(start)..<max(Int(start), Int(end)) }
}

/// The writing, read only, with Comment beside Copy when words are selected.
private struct CommentedText: UIViewRepresentable {
  let text: NSAttributedString
  let marks: [NSRange]
  /// False when its comments can't be read, so none can be made.
  let takesComments: Bool
  let comment: (NSRange) -> Void

  final class Coordinator: NSObject, UITextViewDelegate {
    var comment: (NSRange) -> Void = { _ in }
    var takesComments = false

    func textView(
      _ textView: UITextView, editMenuForTextIn range: NSRange, suggestedActions: [UIMenuElement]
    ) -> UIMenu? {
      guard takesComments else { return UIMenu(children: suggestedActions) }
      let action = UIAction(title: "Comment", image: UIImage(systemName: "text.bubble")) { [comment] _ in comment(range)
      }
      return UIMenu(children: [action] + suggestedActions)
    }
  }

  func makeCoordinator() -> Coordinator { Coordinator() }

  func makeUIView(context: Context) -> UITextView {
    let view = UITextView()
    (view.isEditable, view.isScrollEnabled, view.backgroundColor) = (false, false, .clear)
    (view.textContainerInset, view.textContainer.lineFragmentPadding) = (.zero, 0)
    (view.delegate, view.writingToolsBehavior) = (context.coordinator, .none)
    view.accessibilityIdentifier = "writing"
    return view
  }

  func updateUIView(_ view: UITextView, context: Context) {
    (context.coordinator.comment, context.coordinator.takesComments) = (comment, takesComments)
    let shown = NSMutableAttributedString(attributedString: text)
    for mark in marks where mark.upperBound <= shown.length {
      shown.addAttributes(
        [
          .backgroundColor: UIColor(Color.said), .underlineStyle: NSUnderlineStyle.single.rawValue,
          .underlineColor: UIColor(Color.action),
        ], range: mark)
    }
    if !shown.isEqual(to: view.attributedText) { view.attributedText = shown }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: UITextView, context: Context) -> CGSize? {
    guard let width = proposal.width, width > 0, width < .infinity else { return nil }
    return CGSize(
      width: width, height: uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height)
  }
}

/// A comment's words, with the rubric's bank. An old one emptied is deleted; a new one left empty is never made.
private struct CommentSheet: View {
  let title: String
  let comment: WritingView.Comment
  let quote: String
  let bank: () async -> [BankComment]?
  /// False when it failed: the sheet stays open with the words in it.
  let save: (String) async -> Bool
  @Environment(\.dismiss) private var dismiss
  @State private var text = ""
  @State private var choosing = false

  var body: some View {
    NavigationStack {
      Form {
        Section {
          TextField("Comment", text: $text, axis: .vertical).lineLimit(4...10).writingToolsBehavior(.disabled)
            .accessibilityLabel(title)
            .onChange(of: text) { if text.count > 1000 { text = String(text.prefix(1000)) } }
          Button("From the Bank", systemImage: "tray.full") { choosing = true }
        } header: {
          Text("“\(quote)”").textCase(nil)
        }
        if comment.pin != nil {
          Button("Delete Comment", systemImage: "trash", role: .destructive) { done("") }
        }
      }
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) { Button("Save") { done(text) } }
      }
    }
    .halfSheet()
    .onAppear { text = comment.text }
    .sheet(isPresented: $choosing) { BankSheet(load: bank) { text = $0 } }
  }

  private func done(_ words: String) {
    guard comment.pin != nil || !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
      return dismiss()
    }
    Task { if await save(words) { dismiss() } }
  }
}
