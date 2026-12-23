import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Who the student is, the work they owe, their grade, and Write Comments (features/student/web/Header.tsx).
struct StudentHeader: View {
  let shown: Rules.StudentPageShown
  let classId: Door.ClassId

  var body: some View {
    // Side by side where there is room, or the figures on a line of their own.
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space4) {
        person
        Spacer(minLength: 0)
        figures
      }
      VStack(alignment: .leading, spacing: Look.space4) {
        person
        figures
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, Look.space5)
    .padding(.vertical, 14)
    .background(Look.surface, in: .rect(cornerRadius: Look.radius))
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
  }

  private var person: some View {
    HStack(spacing: Look.space4) {
      StudentPicture(student: shown.student, isLarge: true)
      VStack(alignment: .leading, spacing: 3) {
        Wrapping(across: Look.space2, down: 6) {
          Text(shown.student.name).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
          DesignationTags(of: shown.student.designations)
        }
        facts
      }
    }
  }

  /// Pronouns, number and birthday, those there are, with a dot between.
  private var facts: some View {
    let (pronouns, number, birthday) = (shown.student.pronouns, shown.student.number, shown.figures.birthday)
    return HStack(spacing: 6) {
      if !pronouns.isEmpty { Text(pronouns) }
      if !number.isEmpty {
        if !pronouns.isEmpty { dot }
        StudentNumber(number: number).id(number)
      }
      if !birthday.isEmpty {
        if !(pronouns.isEmpty && number.isEmpty) { dot }
        Text(birthday).help(Labels.birthday)
      }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
  }

  private var dot: some View { Text("·").foregroundStyle(Look.text3).accessibilityHidden(true) }

  private var figures: some View {
    Wrapping(across: Look.space4, down: Look.space2) {
      Owed(name: Shared.missing, titles: shown.figures.missing, colour: Look.noticeText)
      Owed(name: Shared.excused, titles: shown.figures.excused, colour: Look.text)
      Owed(name: Shared.late, titles: shown.figures.late, colour: Look.score2)
      if let level = shown.figures.level {
        let colour = Look.level(level.level)
        grade(level.text, colour, level.word, colour)
          .background(colour.opacity(0.12), in: .rect(cornerRadius: 10))
      }
      if let letter = shown.figures.letter {
        grade(letter.text, Look.text, letter.percent, Look.text2)
          .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Look.border) }
      }
      Link(Labels.writeComments, destination: StudentLinks.comments(classId, shown.student.id))
        .buttonStyle(.borderedProminent)
        .controlSize(.large)
    }
  }

  private func grade(_ figure: String, _ strong: Color, _ word: String, _ quiet: Color) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      Text(figure).font(.system(size: Look.textXl, weight: .bold)).foregroundStyle(strong)
      Text(word).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(quiet)
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 6)
    .accessibilityElement(children: .combine)
  }
}

/// Each designation beside the name, then IEP and Modified.
private struct DesignationTags: View {
  let of: [Door.Designation]

  var body: some View {
    ForEach(of, id: \.code) { DesignationTag(of: $0) }
    if of.contains(where: \.needsIep) { Tag(Text(Labels.iep), Look.score2Text, on: Look.score2Bg) }
    if of.contains(where: \.isModified) { Tag(Text(Labels.modified), Look.modBadge, on: Look.modBadge.opacity(0.1)) }
  }
}

/// Its full words come under the pointer.
private struct DesignationTag: View {
  let of: Door.Designation
  @Environment(Desk.self) private var desk
  @State private var tip = ""

  var body: some View {
    let (ink, paper) = of.isLowIncidence ? (Look.score1Text, Look.score1Bg) : (Look.link, Look.activeLight)
    Tag(Text("\(Text(of.code).bold()) \(of.name)"), ink, on: paper)
      .help(tip)
      .task(id: of) { tip = (try? await desk.door.rules.designationTip(of)) ?? "" }
  }
}

private struct Tag: View {
  let words: Text
  let ink: Color
  let paper: Color

  init(_ words: Text, _ ink: Color, on paper: Color) {
    (self.words, self.ink, self.paper) = (words, ink, paper)
  }

  var body: some View {
    words
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(ink)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(paper, in: .rect(cornerRadius: 6))
  }
}

/// A click copies it, and says so for a moment.
private struct StudentNumber: View {
  let number: String
  @State private var copied = 0
  @State private var isCopied = false

  var body: some View {
    Button(isCopied ? Labels.copied : number) {
      guard Clipboard.put(number) else { return }
      isCopied = true
      copied += 1
    }
    .buttonStyle(.plain)
    .help(Labels.copyNumber)
    .accessibilityLabel(isCopied ? Labels.copied : "\(Labels.number) \(number), \(Labels.copy)")
    .spoken(isCopied ? Labels.copied : nil)
    .task(id: copied) {
      try? await Task.sleep(for: .milliseconds(1500))
      if !Task.isCancelled { isCopied = false }
    }
  }
}

/// How much of their work is this, if any. Pointing at it shows the titles; a press opens them, and they stay.
private struct Owed: View {
  /// As many as the tooltip lists. It can't be scrolled: a press opens them all.
  private static let most = 8

  let name: String
  let titles: [String]
  let colour: Color
  @State private var isOpen = false

  var body: some View {
    if !titles.isEmpty {
      Button {
        isOpen = true
      } label: {
        VStack(alignment: .trailing, spacing: 0) {
          Text("\(titles.count)").font(.system(size: Look.textMd, weight: .bold)).foregroundStyle(colour)
          Text(name).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel("\(titles.count) \(name)")
      .help(tip)
      .popover(isPresented: $isOpen, arrowEdge: .bottom) {
        ViewThatFits(in: .vertical) {
          list
          ScrollView { list }
        }
        .frame(maxHeight: 480)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("\(name) \(Labels.work)")
      }
    }
  }

  private var tip: String {
    let rest = titles.count - Self.most
    return (titles.prefix(Self.most) + (rest > 0 ? ["\(rest) \(Labels.more)"] : [])).joined(separator: "\n")
  }

  private var list: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(titles.indices, id: \.self) { Text(titles[$0]).fixedSize(horizontal: false, vertical: true) }
    }
    .font(.system(size: Look.textBase))
    .foregroundStyle(Look.text)
    .frame(maxWidth: 320, alignment: .leading)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
  }
}
