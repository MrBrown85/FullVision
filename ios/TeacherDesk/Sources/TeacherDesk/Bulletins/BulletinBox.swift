import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.BulletinsLabels

/// The box at the top of Bulletins: one bar until it is opened, then all of a bulletin (web/Composer.tsx). Photos and PDFs
/// can be dropped on it either way. Under it wait the bulletins that were not posted.
struct BulletinBox: View {
  let model: BulletinsModel
  @State private var isChoosing = false
  @State private var isOver = false
  @FocusState private var isOnBar: Bool
  @State private var isOverBar = false

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let box = model.box, let words = model.words {
        Group {
          if box.isOpen {
            BulletinForm(model: model, box: box, words: words) { isChoosing = true }.modifier(Unfolds(fades: true))
          } else {
            bar(box)
          }
        }
        .modifier(Paper())
        .overlay {
          if isOver { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active, lineWidth: 2) }
        }
        .dropDestination(for: URL.self) { files, _ in
          model.add(files)
          return !files.isEmpty
        } isTargeted: {
          isOver = $0
        }
        ForEach(box.returned, id: \.key) { back in returned(back) }
      }
    }
    .fileImporter(
      isPresented: $isChoosing, allowedContentTypes: [.image, .pdf], allowsMultipleSelection: true
    ) { if case .success(let files) = $0 { model.add(files) } }
  }

  private func bar(_ box: Rules.BoxNow) -> some View {
    HStack(spacing: Look.space2) {
      Button {
        model.open()
      } label: {
        Text("\(Labels.writeTo) \(box.className)…")
          .font(.system(size: Look.textMd))
          .foregroundStyle(isOverBar ? Look.text : Look.text2)
          .lineLimit(1)
          .padding(.horizontal, Look.space3)
          .frame(maxWidth: .infinity, minHeight: 36, alignment: .leading)
          .background(Look.segTrack, in: .rect(cornerRadius: 8))
          .contentShape(.rect)
      }
      .buttonStyle(.bare)
      .onHover { isOverBar = $0 }
      .focused($isOnBar)
      .onChange(of: model.deletes) { toButton { isOnBar = true } }
      Button(Labels.addFile) {
        model.open()
        isChoosing = true
      }
      .buttonStyle(.tinted)
      Button(Labels.addLink) { model.open(atLink: true) }.buttonStyle(.tinted)
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
  }

  private func returned(_ back: Rules.NotPosted) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
      Text(back.words).fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      Button(Labels.putBack) { model.puttingBack = back }
      Button(Labels.dismiss) { model.dismiss(back.key) }
    }
    .font(.system(size: Look.textSm))
    .padding(.horizontal, 14)
    .padding(.vertical, 10)
    .modifier(Paper())
    .onAppear { AccessibilityNotification.Announcement(back.words).post() }
  }
}

/// All of a bulletin, to write or to change (web/ComposerForm.tsx).
private struct BulletinForm: View {
  let model: BulletinsModel
  let box: Rules.BoxNow
  let words: Door.BulletinWords
  let chooseFiles: () -> Void
  @FocusState private var isOnLink: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Segments(Labels.kind, selection: bound(\.kind)) {
        Text(Labels.announcement).tag(Door.BulletinWords.Kind.announcement)
        Text(Labels.reminder).tag(Door.BulletinWords.Kind.reminder)
      }
      .labelsHidden()
      .buttonSizing(.flexible)
      text
      if words.kind == .reminder { reminder }
      if words.hasLink { link }
      files
      if !box.says.isEmpty {
        Text(box.says).font(.system(size: Look.textSm)).foregroundStyle(Look.danger)
          .fixedSize(horizontal: false, vertical: true)
      }
      HStack(spacing: Look.space3) {
        VStack(alignment: .leading, spacing: 2) {
          Text(Labels.letReact).fontWeight(.medium)
          if words.reactionsOn { Text(box.reactions) }
        }
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
        .accessibilityHidden(true)
        Spacer(minLength: 0)
        Toggle(Labels.letReact, isOn: bound(\.reactionsOn)).toggleStyle(.houseSwitch).labelsHidden()
      }
      buttons
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 14)
    .disabled(box.isBusy)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(box.isEditing ? Labels.edit : "\(Labels.writeTo) \(box.className)")
    .spoken(box.says)
    .onChange(of: model.linkTurns, initial: true) { if model.linkTurns > 0 { isOnLink = true } }
  }

  private func bound<Value>(_ part: WritableKeyPath<Door.BulletinWords, Value>) -> Binding<Value> {
    Binding {
      words[keyPath: part]
    } set: { value in
      model.write { $0[keyPath: part] = value }
    }
  }

  private var text: some View {
    VStack(alignment: .trailing, spacing: Look.space1) {
      WordsField(
        text: bound(\.text), name: Labels.words, isFirst: model.wordsTurns > 0 && model.linkTurns == 0,
        turns: model.wordsTurns
      )
      .modifier(WordsEdge(isEmpty: words.text.isEmpty, asks: "\(Labels.writeTo) \(box.className)", isWrong: box.isOver))
      if !box.count.isEmpty {
        Text(box.count)
          .font(.system(size: Look.textXs, weight: box.isOver ? .semibold : .regular))
          .monospacedDigit()
          .foregroundStyle(box.isOver ? Look.danger : Look.text3)
      }
    }
  }

  /// Its last day, and the work it is about.
  private var reminder: some View {
    HStack(spacing: Look.space5) {
      if box.hasLastDay {
        DayPicked(name: Labels.until, day: words.until, first: box.firstLastDay) { day in
          model.write { $0.until = day }
        }
      }
      HousePicker(Labels.linkTo, selection: bound(\.workId)) {
        Text("None").tag(Door.AssessmentId?.none)
        ForEach(box.work) { Text($0.title).tag(Optional($0.id)) }
      }
      .frame(maxWidth: 320)
      Spacer(minLength: 0)
    }
  }

  private var link: some View {
    HStack(spacing: Look.space3) {
      TextField(Labels.linkAddress, text: bound(\.link), prompt: Text("https://")).focused($isOnLink)
        .accessibilityLabel(Labels.linkAddress)
      TextField(Labels.linkName, text: bound(\.linkName), prompt: Text("\(Labels.linkName) (Optional)"))
        .accessibilityLabel("\(Labels.linkName) (Optional)")
    }
    .textFieldStyle(.house)
  }

  /// One for each file, those it already has and the new ones, and one while any is still being made into pages.
  @ViewBuilder private var files: some View {
    ForEach(box.files, id: \.key) { file in
      HStack(spacing: 10) {
        Text(file.name).lineLimit(1)
        Spacer(minLength: 0)
        Text(file.pages).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        Button(Labels.remove) { model.remove(file) }
          .buttonStyle(.bare)
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.danger)
          .accessibilityLabel("\(Labels.remove) \(file.name)")
      }
      .modifier(FileRow())
    }
    if box.isReading { Text(Labels.reading).foregroundStyle(Look.text2).modifier(FileRow()) }
    if box.hasNewPhoto { Text(Labels.faces).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
  }

  private var buttons: some View {
    HStack(spacing: Look.space2) {
      Group {
        Button(Labels.addFile, action: chooseFiles)
        if !words.hasLink { Button(Labels.addLink) { model.open(atLink: true) } }
      }
      .buttonStyle(.tinted)
      Spacer(minLength: 0)
      Button(Labels.cancel, role: .cancel) { model.cancel() }
      Button(box.isEditing ? Labels.save : box.isBusy ? Labels.posting : Labels.post) { model.send() }
        .buttonStyle(.main)
        .keyboardShortcut(.return, modifiers: .command)
        .disabled(!box.canPost)
    }
  }
}

private struct FileRow: ViewModifier {
  func body(content: Content) -> some View {
    content
      .padding(.horizontal, 10)
      .frame(maxWidth: .infinity, minHeight: 34, alignment: .leading)
      .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
  }
}
