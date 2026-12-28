import FullVisionKit
import SwiftUI
import TeacherKit

/// What came in, on the card: the pages, the writing, the recording or the kept file, or Nothing Handed In.
struct WorkOnCard: View {
  let page: GradePage
  let work: CardWork
  @Environment(Teacher.self) private var teacher
  @State private var reading: Reading?

  var body: some View {
    if let notIn = work.notIn {
      NothingIn(page: page, notIn: notIn)
    } else {
      Card {
        VStack(alignment: .leading, spacing: 12) {
          Text(work.line ?? "").font(.subheadline).foregroundStyle(Color.ink2)
          if let files = work.files, !files.isEmpty { pages(files) }
          if let writing = work.writing { lines(writing) }
          if work.recording == true { RecordingView(page: page) }
          if let kept = work.kept { KeptFileView(page: page, kept: kept) }
          if let note = work.note, !note.isEmpty { Text("“\(note)”") }
        }
      }
      .fullScreenCover(item: $reading) { ReaderView(page: page, start: $0) }
    }
  }

  private func pages(_ files: [CardWork.File]) -> some View {
    ScrollView(.horizontal) {
      HStack(spacing: 10) {
        ForEach(Array(files.enumerated()), id: \.element.id) { at, file in
          Button {
            reading = .page(at)
          } label: {
            WorkPicture(page: page, file: file.id, marks: file.marks ?? [])
              .frame(height: files.count > 1 ? 260 : 320)
          }
          .buttonStyle(.plain)
          .accessibilityLabel(file.label)
          .accessibilityHint("Opens it full screen")
        }
      }
    }
    .scrollIndicators(.hidden)
  }

  private func lines(_ writing: CardWork.Lines) -> some View {
    Button {
      reading = .writing
    } label: {
      VStack(alignment: .leading, spacing: 6) {
        if !writing.title.isEmpty { Text(writing.title).font(.headline) }
        ForEach(writing.rest, id: \.self) { Text($0) }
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

/// Nothing Handed In: Add Work, a status, and Grade From Paper.
private struct NothingIn: View {
  let page: GradePage
  let notIn: CardWork.NotIn
  @Environment(Teacher.self) private var teacher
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
          Text(notIn.late).font(.subheadline.weight(.semibold)).foregroundStyle(Color.missing)
        }
        BigButton(notIn.add, systemImage: "camera") { adding = true }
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
        if let paper = notIn.paper, paper.can { fromPaper(paper) }
      }
    }
    .sheet(isPresented: $adding) { AddWorkView(assessment: page.aid, student: page.sid) }
  }

  private func fromPaper(_ paper: CardWork.NotIn.Paper) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("Grade From Paper").font(.headline).padding(.top, 4)
      Text("Sets every row that has no level, or tap a row below to grade it alone.")
        .font(.subheadline).foregroundStyle(Color.ink2)
      Menu {
        ForEach(paper.levels, id: \.value) { level in
          Button(level.title) {
            Task {
              guard let cell = grading.cell(page) else { return }
              grading.say((try? await grading.rules.setToPicked(cell, level: level.value)) ?? nil)
            }
          }
        }
      } label: {
        Label(paper.title, systemImage: "checkmark.seal").fontWeight(.semibold)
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
  let file: String
  var marks: [WorkMark] = []
  var which = "page"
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
    .task(id: file) {
      image = await teacher.workPicture(page, file, which)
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
  @State private var work: CardWork?
  @State private var isRead = false

  var body: some View {
    Group {
      if let file = work?.files?.first {
        WorkPicture(page: page, file: file.id, marks: file.marks ?? [])
      } else if let writing = work?.writing {
        VStack(alignment: .leading, spacing: 8) {
          Text(writing.title).font(.headline)
          ForEach(writing.rest, id: \.self) { Text($0) }
        }
      } else {
        Text(work?.line ?? (isRead ? "Nothing Handed In" : ""))
      }
    }
    .padding(16)
    .frame(width: 300)
    .frame(minHeight: 120)
    .task {
      work = await teacher.grade("cardWork", page.aid, page.sid)
      isRead = true
    }
  }
}

extension Teacher {
  /// A page's picture, whole or as its thumbnail.
  func workPicture(_ page: GradePage, _ file: String, _ which: String) async -> UIImage? {
    guard let address: String = await grade("picture", page.aid, page.sid, file, which) else { return nil }
    return await bytes(address).flatMap(UIImage.init(data:))
  }

  /// The bytes at an address the engine gave, which it then lets go of.
  func bytes(_ address: String) async -> Data? {
    let data = engine.picture(address)
    let _: Bool? = await grade("letGo", address)
    return data
  }
}
