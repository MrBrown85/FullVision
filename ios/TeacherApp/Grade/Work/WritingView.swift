import FullVisionKit
import SwiftUI

/// A student's writing to read, with the teacher's comments on it: select words and choose Comment. Each comment is
/// numbered, tinted where it is and written out under the writing.
struct WritingView: View {
  struct Comment: Decodable, Equatable, Identifiable, Sendable {
    let id: String
    let start: Int
    let end: Int
    let text: String
  }
  private struct Loaded: Decodable, Equatable, Sendable {
    let body: WritingBody
    let plain: String
    let comments: [Comment]
    let rev: Int
  }

  let page: GradePage
  @Environment(Teacher.self) private var teacher
  @State private var loaded: Loaded?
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
          quote: WritingMap(loaded.body, plain: loaded.plain).quote(comment.start..<comment.end),
          bank: { await teacher.grade("wholeBank", page.aid, page.sid) ?? [] },
          save: { await save(comment, $0, loaded.rev) })
      }
    }
  }

  private func content(_ loaded: Loaded, width: CGFloat) -> some View {
    let map = WritingMap(loaded.body, plain: loaded.plain)
    return VStack(alignment: .leading, spacing: 16) {
      Card {
        CommentedText(
          text: RichText.string(loaded.body, width: width), marks: loaded.comments.map { map.shown($0.start..<$0.end) }
        ) { picked in
          guard let at = map.plain(picked) else { return }
          open = Comment(id: "", start: at.lowerBound, end: at.upperBound, text: "")
        }
      }
      if loaded.comments.isEmpty {
        Text("Select words in the writing, then choose Comment.").font(.subheadline).foregroundStyle(Color.ink2)
      }
      ForEach(Array(loaded.comments.enumerated()), id: \.element.id) { at, comment in
        Button {
          open = comment
        } label: {
          HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text("\(at + 1)").font(.footnote.bold()).foregroundStyle(.white).frame(minWidth: 24, minHeight: 24)
              .background(Color.action, in: .rect(cornerRadius: 6))
            VStack(alignment: .leading, spacing: 4) {
              Text("“\(map.quote(comment.start..<comment.end))”").font(.subheadline).foregroundStyle(Color.ink2)
                .lineLimit(2)
              Text(comment.text).foregroundStyle(Color.ink)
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

  private func number(of comment: Comment, in loaded: Loaded) -> Int {
    loaded.comments.filter { $0.id != comment.id && ($0.start, $0.end) < (comment.start, comment.end) }.count + 1
  }

  private func read() async {
    loaded = await teacher.grade("writing", page.aid, page.sid) ?? loaded
    failed = loaded == nil
  }

  private func save(_ comment: Comment, _ text: String, _ rev: Int) async -> Bool {
    let new: [String: Any] = ["id": comment.id, "start": comment.start, "end": comment.end, "text": text]
    return await teacher.mark("saveWritingComment", page.aid, page.sid, new, rev) != nil
  }
}

/// The writing, read only, with Comment beside Copy when words are selected.
private struct CommentedText: UIViewRepresentable {
  let text: NSAttributedString
  let marks: [NSRange]
  let comment: (NSRange) -> Void

  final class Coordinator: NSObject, UITextViewDelegate {
    var comment: (NSRange) -> Void = { _ in }

    func textView(
      _ textView: UITextView, editMenuForTextIn range: NSRange, suggestedActions: [UIMenuElement]
    ) -> UIMenu? {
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
    context.coordinator.comment = comment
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
  let bank: () async -> [BankComment]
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
        if !comment.id.isEmpty {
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
    .presentationDetents([.medium, .large])
    .onAppear { text = comment.text }
    .sheet(isPresented: $choosing) { BankSheet(load: bank) { text = $0 } }
  }

  private func done(_ words: String) {
    guard !comment.id.isEmpty || !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
      return dismiss()
    }
    Task { if await save(words) { dismiss() } }
  }
}
