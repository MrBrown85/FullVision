import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Who the student is, the work they owe, their grade, and Write Comments (features/student/web/Header.tsx).
struct StudentHeader: View {
  let shown: Rules.StudentPageShown
  let writeComments: () -> Void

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
          ForEach(shown.tags, id: \.self) { Tag(says: $0) }
        }
        facts
      }
    }
  }

  /// Those that are set, with a dot between.
  private var facts: some View {
    HStack(spacing: 6) {
      ForEach(shown.facts, id: \.self) { fact in
        if fact != shown.facts.first { dot }
        switch fact.kind {
        case .number: StudentNumber(number: fact.text).id(fact.text)
        case .birthday: Text(fact.text).help(Labels.birthday)
        case .pronouns: Text(fact.text)
        }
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
        grade(level.text, level.word, colour, colour).background(colour.opacity(0.12), in: .rect(cornerRadius: 10))
      }
      if let letter = shown.figures.letter {
        grade(letter.text, letter.percent, Look.text, Look.text2)
          .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Look.border) }
      }
      Button(Labels.writeComments, action: writeComments)
        .buttonStyle(.main)
        .controlSize(.large)
    }
  }

  private func grade(_ figure: String, _ word: String, _ strong: Color, _ quiet: Color) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      Text(figure).font(.system(size: Look.textXl, weight: .bold)).foregroundStyle(strong)
      Text(word).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(quiet)
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 6)
    .accessibilityElement(children: .combine)
  }
}

/// Its full words come under the pointer.
private struct Tag: View {
  let says: Rules.StudentTag

  var body: some View {
    let (ink, paper): (Color, Color) =
      switch says.kind {
      case .plain: (Look.link, Look.activeLight)
      case .low: (Look.score1Text, Look.score1Bg)
      case .iep: (Look.score2Text, Look.score2Bg)
      case .modified: (Look.modBadge, Look.modBadge.opacity(0.1))
      }
    (says.code.isEmpty ? Text(says.words) : Text("\(Text(says.code).bold()) \(says.words)"))
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(ink)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(paper, in: .rect(cornerRadius: 6))
      .help(says.tip)
  }
}

/// A click copies it, and says so for a moment.
private struct StudentNumber: View {
  let number: String
  @State private var isCopied = false

  var body: some View {
    Button(isCopied ? Labels.copied : number) { isCopied = Clipboard.put(number) }
      .buttonStyle(.bare)
      .help(Labels.copyNumber)
      .accessibilityLabel(isCopied ? Labels.copied : "\(Labels.number) \(number), \(Labels.copy)")
      .spoken(isCopied ? Labels.copied : nil)
      .task(id: isCopied) {
        if (try? await Task.sleep(for: .milliseconds(1500))) != nil { isCopied = false }
      }
  }
}

/// How much of their work is this, if any. Pointing at it shows the titles; a press opens them, and they stay.
private struct Owed: View {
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
      .buttonStyle(.bare)
      .accessibilityLabel("\(titles.count) \(name)")
      .help(titles.joined(separator: "\n"))
      .popover(isPresented: $isOpen, arrowEdge: .bottom) {
        // A long list scrolls.
        ViewThatFits(in: .vertical) {
          list
          ScrollView { list }
        }
        .frame(maxHeight: 480)
      }
    }
  }

  private var list: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(titles.indices, id: \.self) { Text(titles[$0]).fixedSize(horizontal: false, vertical: true) }
    }
    .font(.system(size: Look.textBase))
    .frame(maxWidth: 320, alignment: .leading)
    .padding(Look.space3)
  }
}
