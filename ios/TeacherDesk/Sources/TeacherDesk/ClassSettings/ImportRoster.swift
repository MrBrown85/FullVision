import Observation
import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.ClassSettingsLabels

/// The class list a teacher chooses or drops. It is read on this Mac and goes nowhere: only what is said of it is held,
/// and only while it is on screen (features/class-settings/web/ImportRoster.tsx).
@MainActor @Observable
final class ClassListFile {
  struct Read: Equatable {
    let fileName: String
    let card: Rules.ClassListCard
  }

  var read: Read?
  /// The place to drop one, in a class that has students.
  var isOpen = false
  var isChoosing = false
  /// The last file chosen: one slow to open says nothing once another is.
  @ObservationIgnored private var wanted: URL?

  func take(_ file: URL, _ rules: Rules) async {
    wanted = file
    let text = await Task.detached { () -> String? in
      let isOurs = file.startAccessingSecurityScopedResource()
      defer { if isOurs { file.stopAccessingSecurityScopedResource() } }
      guard let data = try? Data(contentsOf: file) else { return nil }
      // Excel on Windows saves CSV its own way.
      return String(bytes: data, encoding: .utf8) ?? String(bytes: data, encoding: .windowsCP1252)
    }.value
    guard let card = try? await rules.readClassList(file.lastPathComponent, text: text, namesIn: nil), wanted == file
    else { return }
    read = Read(fileName: file.lastPathComponent, card: card)
  }

  func cancel() { (wanted, read, isOpen) = (nil, nil, false) }
}

struct ChoosesClassList: ViewModifier {
  @Bindable var list: ClassListFile
  let rules: Rules

  /// An Excel file can be chosen, to be told how to save it as CSV.
  private static let kinds = [
    .commaSeparatedText, .tabSeparatedText, .plainText, .spreadsheet, UTType(filenameExtension: "xlsx"),
    UTType(filenameExtension: "xls"),
  ].compactMap(\.self)

  func body(content: Content) -> some View {
    content
      .fileImporter(isPresented: $list.isChoosing, allowedContentTypes: Self.kinds) { chosen in
        if case .success(let file) = chosen { Task { await list.take(file, rules) } }
      }
      .dropDestination(for: URL.self) { files, _ in
        guard let file = files.first, file.isFileURL else { return false }
        Task { await list.take(file, rules) }
        return true
      }
  }
}

private struct Template: View {
  var body: some View { Link(Labels.downloadTemplate, destination: Today.at("/roster-template.csv")) }
}

private let guide = Today.at("/help/get-a-class-list-from-myeducation-bc")

/// In place of the table, in a class with no students.
struct ImportFirst: View {
  let list: ClassListFile
  let today: URL

  var body: some View {
    if let read = list.read {
      ClassListCard(read: read, list: list, today: today)
    } else {
      HStack(alignment: .top, spacing: Look.space5) {
        VStack(spacing: Look.space3) {
          Image(systemName: "square.and.arrow.down").font(.system(size: 32)).foregroundStyle(Look.text3)
            .accessibilityHidden(true)
          Text(Labels.addYourStudents)
            .font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
          Text(Labels.dropFirst)
          Button(Labels.chooseFile) { list.isChoosing = true }.buttonStyle(.borderedProminent).controlSize(.large)
          Text(Labels.notUploaded).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
        .multilineTextAlignment(.center)
        .padding(Look.space6)
        .frame(maxWidth: .infinity)
        .modifier(DropEdge())
        VStack(alignment: .leading, spacing: Look.space4) {
          VStack(alignment: .leading, spacing: Look.space2) {
            heading(Labels.getList)
            Text("1. In MyEd, open **Gradebook** and choose this class.")
            Text("2. Choose **Roster** on the left.")
            Text(
              """
              3. For birthdays and student numbers, choose your **FullVision** field set above the list. Show Me With \
              Pictures makes it, once.
              """)
            Text("4. Select the printer icon, then **CSV**. It goes to your Downloads folder.")
            Link(Labels.showMe, destination: guide)
          }
          VStack(alignment: .leading, spacing: Look.space2) {
            heading(Labels.noList)
            Text(Labels.aboutTemplate)
            Template().buttonStyle(.bordered)
          }
          HStack {
            Text(Labels.aFew)
            Link(Labels.addStudent, destination: today).buttonStyle(.bordered)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .fixedSize(horizontal: false, vertical: true)
      .font(.system(size: Look.textBase))
      .frame(maxWidth: 960)
    }
  }

  private func heading(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
  }
}

/// Over the table, in a class with students.
struct ImportAgain: View {
  let list: ClassListFile
  let today: URL

  var body: some View {
    if let read = list.read {
      ClassListCard(read: read, list: list, today: today)
    } else {
      HStack(spacing: Look.space3) {
        VStack(alignment: .leading, spacing: Look.space1) {
          Text(Labels.dropAgain).bold()
          Text(Labels.matched).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          Link(Labels.getMyEdList, destination: guide).font(.system(size: Look.textSm))
        }
        Spacer(minLength: 0)
        Template()
        Button(Labels.cancel) { list.cancel() }
        Button(Labels.chooseFile) { list.isChoosing = true }.buttonStyle(.borderedProminent)
      }
      .font(.system(size: Look.textBase))
      .padding(Look.space4)
      .modifier(DropEdge())
    }
  }
}

/// A dashed edge, where a file can be dropped.
private struct DropEdge: ViewModifier {
  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    content.background(Look.surface, in: shape)
      .overlay { shape.strokeBorder(Look.dividerHeavy, style: StrokeStyle(lineWidth: 1, dash: [5, 4])) }
  }
}

/// What the file is, and what to do next. Choosing the names' column and adding the students open today's page, until
/// the review is here.
private struct ClassListCard: View {
  let read: ClassListFile.Read
  let list: ClassListFile
  let today: URL

  private var isProblem: Bool { read.card.kind != .read && read.card.kind != .noNames }

  var body: some View {
    let (card, isRead) = (read.card, read.card.kind == .read)
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space2) {
        Image(systemName: isRead ? "checkmark.circle.fill" : "exclamationmark.circle.fill")
          .foregroundStyle(isRead ? Look.score3 : Look.noticeText)
          .accessibilityHidden(true)
        Text(card.title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
      }
      Text("\(card.before)\(Text(read.fileName).bold())\(card.after)")
      Text(card.hint).foregroundStyle(Look.text2)
      HStack(spacing: Look.space2) {
        if isProblem {
          Button(Labels.anotherFile) { list.isChoosing = true }.buttonStyle(.borderedProminent)
        } else {
          Link(isRead ? Labels.openInToday : Labels.chooseNames, destination: today).buttonStyle(.borderedProminent)
          Button(isRead ? Labels.differentFile : Labels.anotherFile) { list.isChoosing = true }
        }
        Button(Labels.cancel) { list.cancel() }
      }
    }
    .font(.system(size: Look.textBase))
    .fixedSize(horizontal: false, vertical: true)
    .padding(Look.space5)
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(Paper())
    .onAppear { AccessibilityNotification.Announcement(card.title).post() }
  }
}
