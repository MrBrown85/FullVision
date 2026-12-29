import FullVisionKit
import SwiftUI
import TeacherKit

/// What came in, on the card: the pages, the writing, the recording, a kept file or a link, or Nothing Handed In.
struct WorkOnCard: View {
  let page: GradePage
  let work: Rules.PhoneCardWork
  @Environment(Teacher.self) private var teacher
  @State private var reading: Reading?

  var body: some View {
    if let nothing = work.nothingIn {
      NothingIn(page: page, nothing: nothing)
    } else {
      Card {
        VStack(alignment: .leading, spacing: 12) {
          if !work.line.isEmpty { Text(work.line).font(.subheadline).foregroundStyle(Color.ink2) }
          if work.offersAgain {
            DidNotLoad(title: work.said) { await again() }
          } else if !work.said.isEmpty {
            ProgressView(work.said).frame(maxWidth: .infinity)
          }
          if !work.pages.isEmpty { pages(work.pages) }
          ForEach(work.writings) { lines($0) }
          if work.hasRecording { RecordingView(page: page) }
          ForEach(work.files) { KeptFileView(file: $0) }
          ForEach(work.links, id: \.address) { link in SentLink(name: link.name, address: link.address) }
          if !work.note.isEmpty { Text("“\(work.note)”") }
        }
      }
      .fullScreenCover(item: $reading) { ReaderView(page: page, start: $0) }
    }
  }

  private func again() async {
    guard let openClass = teacher.openClass else { return }
    try? await teacher.door.lookAgain(openClass)
  }

  private func pages(_ files: [Rules.PhoneWorkPage]) -> some View {
    ScrollView(.horizontal) {
      HStack(spacing: 10) {
        ForEach(Array(files.enumerated()), id: \.element.id) { at, file in
          Button {
            reading = .page(at)
          } label: {
            WorkPicture(page: page, id: file.id, marks: file.marks)
              .frame(height: files.count > 1 ? 260 : 320)
          }
          .buttonStyle(.plain)
          .accessibilityLabel(file.name)
          .accessibilityHint("Opens it full screen")
        }
      }
    }
    .scrollIndicators(.hidden)
  }

  private func lines(_ writing: Rules.PhoneWorkWriting) -> some View {
    Button {
      reading = .writing(writing.id)
    } label: {
      VStack(alignment: .leading, spacing: 6) {
        if !writing.by.isEmpty { Text(writing.by).font(.subheadline).foregroundStyle(Color.ink2) }
        if let title = writing.lines.first { Text(title).font(.headline) }
        ForEach(writing.lines.dropFirst(), id: \.self) { Text($0) }
        Label("Read", systemImage: "arrow.up.left.and.arrow.down.right")
          .font(.subheadline.weight(.semibold)).foregroundStyle(Color.action).padding(.top, 4)
      }
      .foregroundStyle(Color.ink)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(12)
      .background(Color.page, in: .rect(cornerRadius: 12))
    }
    .buttonStyle(.plain)
    .accessibilityHint("Opens it full screen")
  }
}

/// A link sent as the work, or in place of a recording. It opens outside the app.
struct SentLink: View {
  let name: String
  /// '' for one that isn't a web address, which only shows.
  let address: String

  var body: some View {
    if let url = URL(string: address), !address.isEmpty {
      Link(destination: url) { Label(name, systemImage: "link").frame(minHeight: 44) }
    } else {
      Label(name, systemImage: "link").foregroundStyle(Color.ink2)
    }
  }
}

/// Nothing Handed In: Add Work, a status, and Grade From Paper.
private struct NothingIn: View {
  let page: GradePage
  let nothing: Rules.PhoneNothingIn
  @Environment(Grading.self) private var grading
  @State private var adding = false

  private var person: Rules.PhonePerson? {
    grading.cards[page.id]?.people.first { $0.studentId == page.student }
  }

  var body: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        Pair {
          Text("Nothing Handed In").font(.headline)
        } trailing: {
          Text(nothing.late).font(.subheadline.weight(.semibold)).foregroundStyle(Color.missing)
        }
        BigButton(nothing.title, systemImage: "camera") { adding = true }
        if let person {
          Switcher(
            name: "Status",
            chosen: Binding(
              get: { person.status },
              set: { status in
                if let now = status ?? person.status { grading.setStatus(page, person.studentId, now) }
              }),
            choices: [("None", nil), ("Missing", Door.Status.missing), ("Excused", .excused)])
        }
        if !nothing.setTo.isEmpty { fromPaper }
      }
    }
    .sheet(isPresented: $adding) { AddWorkView(assessment: page.aid, student: page.sid) }
  }

  private var fromPaper: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("Grade From Paper").font(.headline).padding(.top, 4)
      Text("Sets every row that has no level, or tap a row below to grade it alone.")
        .font(.subheadline).foregroundStyle(Color.ink2)
      Menu {
        ForEach(nothing.levels, id: \.level) { level in
          Button(level.name) {
            Task {
              guard let cell = grading.cell(page) else { return }
              grading.say((try? await grading.rules.setToPicked(cell, level: level.level)) ?? nil)
            }
          }
        }
      } label: {
        Label(nothing.setTo, systemImage: "checkmark.seal").fontWeight(.semibold)
          .frame(maxWidth: .infinity, minHeight: 34)
      }
      .buttonStyle(.bordered)
      .buttonBorderShape(.roundedRectangle(radius: 12))
    }
  }
}

/// A page of work with its marks over it, at the size it is given.
struct WorkPicture: View {
  let page: GradePage
  let id: Door.PageId
  var marks: [Rules.PhonePageMark] = []
  var size = Door.PictureSize.page
  @Environment(Teacher.self) private var teacher
  @State private var image: UIImage?
  @State private var failed = false

  var body: some View {
    Group {
      if let image {
        Image(uiImage: image).resizable().scaledToFit()
          .overlay { MarksOver(marking: Marking(marks.map(\.kit))) }
      } else {
        Color.page.aspectRatio(0.77, contentMode: .fit).overlay {
          if failed {
            Image(systemName: "photo.badge.exclamationmark").foregroundStyle(Color.ink2)
          } else {
            ProgressView()
          }
        }
      }
    }
    .clipShape(.rect(cornerRadius: 10))
    .overlay { RoundedRectangle(cornerRadius: 10).stroke(Color.hairline) }
    .task(id: id) {
      image = await teacher.picture(page, id, size)
      failed = image == nil
    }
  }
}

/// A page's lines, ticks and numbered notes, drawn small.
private struct MarksOver: View {
  let marking: Marking

  var body: some View {
    Canvas { context, size in
      let place = { (at: CGPoint) in CGPoint(x: at.x * size.width, y: at.y * size.height) }
      for line in marking.lines {
        var path = Path()
        path.addLines(line.points.map(place))
        let width = size.width * (line.highlight ? PageDrawing.highlight : PageDrawing.pen)
        context.stroke(
          path, with: .color(MarkedPage.color(line.ink).opacity(line.highlight ? 0.3 : 1)),
          style: StrokeStyle(lineWidth: max(1, width), lineCap: .round, lineJoin: .round))
      }
      for sign in marking.signs {
        context.draw(
          Text(sign.tick ? "✓" : "✗").font(.system(size: 16, weight: .heavy)).foregroundStyle(
            MarkedPage.color(sign.ink)),
          at: place(sign.at))
      }
      for note in marking.notes {
        let at = place(note.at)
        let box = CGRect(x: at.x - 8, y: at.y - 8, width: 16, height: 16)
        context.fill(Path(ellipseIn: box), with: .color(MarkedPage.color(.red)))
        context.draw(Text("\(note.number)").font(.system(size: 10, weight: .heavy)).foregroundStyle(.white), at: at)
      }
    }
    .accessibilityHidden(true)
  }
}

/// A student's first page, or their writing's first lines: the class list's peek.
struct FirstPage: View {
  let page: GradePage
  @Environment(Teacher.self) private var teacher
  @State private var work: Rules.PhoneCardWork?
  @State private var isRead = false

  var body: some View {
    Group {
      if let file = work?.pages.first {
        WorkPicture(page: page, id: file.id, marks: file.marks)
      } else if let writing = work?.writings.first {
        VStack(alignment: .leading, spacing: 8) {
          Text(writing.lines.first ?? "").font(.headline)
          ForEach(writing.lines.dropFirst(), id: \.self) { Text($0) }
        }
      } else {
        Text(work.flatMap { $0.line.isEmpty ? nil : $0.line } ?? (isRead ? "Nothing Handed In" : ""))
      }
    }
    .padding(16)
    .frame(width: 300)
    .frame(minHeight: 120)
    .task {
      guard let openClass = teacher.openClass else { return }
      let cell = Door.Cell(classId: openClass, studentId: page.student, assessmentId: page.assessment)
      work = (try? await teacher.door.rules.readPhoneWork(cell)) ?? nil
      isRead = true
    }
  }
}
