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
    /// What is in it, for the review.
    let text: String
  }

  private(set) var read: Read?
  /// The file, once it can be checked. Each file has its own.
  private(set) var review: ImportReviewModel?
  /// The place to drop one, in a class that has students.
  var isOpen = false
  var isChoosing = false
  private let desk: Desk
  private let classId: Door.ClassId
  /// The last file chosen: one slow to open says nothing once another is.
  @ObservationIgnored private var wanted: URL?

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  func take(_ file: URL) async {
    wanted = file
    let text = await Task.detached { () -> String? in
      let isOurs = file.startAccessingSecurityScopedResource()
      defer { if isOurs { file.stopAccessingSecurityScopedResource() } }
      guard let data = try? Data(contentsOf: file) else { return nil }
      // Excel on Windows saves CSV its own way.
      return String(bytes: data, encoding: .utf8) ?? String(bytes: data, encoding: .windowsCP1252)
    }.value
    guard let card = try? await desk.door.rules.readClassList(file.lastPathComponent, text: text, namesIn: nil),
      wanted == file
    else { return }
    read = Read(fileName: file.lastPathComponent, card: card, text: text ?? "")
    review = nil
    if card.kind == .read { check() }
  }

  /// Opens the review. A file with no column of names gets there by Choose the Name Column.
  func check() {
    if let read { review = ImportReviewModel(desk, classId, read) }
  }

  func cancel() { (wanted, read, review, isOpen) = (nil, nil, nil, false) }
}

struct ChoosesClassList: ViewModifier {
  @Bindable var list: ClassListFile

  /// An Excel file can be chosen, to be told how to save it as CSV.
  private static let kinds = [
    .commaSeparatedText, .tabSeparatedText, .plainText, .spreadsheet, UTType(filenameExtension: "xlsx"),
    UTType(filenameExtension: "xls"),
  ].compactMap(\.self)

  func body(content: Content) -> some View {
    content
      .fileImporter(isPresented: $list.isChoosing, allowedContentTypes: Self.kinds) { chosen in
        if case .success(let file) = chosen { Task { await list.take(file) } }
      }
  }
}

/// A dashed edge, where a file can be dropped. It lights while one is over it, and takes the first.
private struct DropEdge: ViewModifier {
  let list: ClassListFile
  @State private var isOver = false

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    content.background(Look.surface, in: shape)
      .overlay { shape.strokeBorder(Look.dividerHeavy, style: StrokeStyle(lineWidth: 1, dash: [5, 4])) }
      .contentShape(shape)
      .dropDestination(for: URL.self) { files, _ in
        guard let file = files.first, file.isFileURL else { return false }
        Task { await list.take(file) }
        return true
      } isTargeted: {
        isOver = $0
      }
      .overlay {
        if isOver { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active, lineWidth: 2) }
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
  /// Opens Add Student.
  let type: () -> Void
  let done: (Rules.ImportDone) -> Void

  var body: some View {
    if let read = list.read {
      ClassListChosen(read: read, list: list, done: done)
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
        .modifier(DropEdge(list: list))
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
            Button(Labels.addStudent, action: type)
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
  let done: (Rules.ImportDone) -> Void

  var body: some View {
    if let read = list.read {
      ClassListChosen(read: read, list: list, done: done)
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
      .modifier(DropEdge(list: list))
    }
  }
}

/// The file chosen: checked before anything is saved, or why it can't be read.
private struct ClassListChosen: View {
  let read: ClassListFile.Read
  let list: ClassListFile
  let done: (Rules.ImportDone) -> Void

  var body: some View {
    if let review = list.review {
      ImportReview(model: review, list: list) {
        list.cancel()
        done($0)
      }
      .id(ObjectIdentifier(review))
    } else {
      card
    }
  }

  private var card: some View {
    let card = read.card
    return VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space2) {
        Image(systemName: "exclamationmark.circle.fill").foregroundStyle(Look.noticeText).accessibilityHidden(true)
        Text(card.title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
      }
      Text("\(card.before)\(Text(read.fileName).bold())\(card.after)")
      Text(card.hint).foregroundStyle(Look.text2)
      HStack(spacing: Look.space2) {
        if card.kind == .noNames {
          Button(Labels.chooseNames) { list.check() }.buttonStyle(.borderedProminent)
          Button(Labels.anotherFile) { list.isChoosing = true }
        } else {
          Button(Labels.anotherFile) { list.isChoosing = true }.buttonStyle(.borderedProminent)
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
