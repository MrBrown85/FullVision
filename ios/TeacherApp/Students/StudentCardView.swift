import FullVisionKit
import SwiftUI
import TeacherKit

/// One student's card (teacher-mobile/student-card.ts): the name, the level and its bars, + Observe and Profile, what is
/// still to grade or return, then the five newest pieces with a result and All N Pieces.
struct StudentCardView: View {
  let student: Rules.PhoneCard
  let model: StudentsModel
  let open: (Stop) -> Void
  @Environment(\.dynamicTypeSize) private var size
  @State private var hasMore = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        Button {
          open(.everyone)
        } label: {
          who
        }.buttonStyle(NamePress())
        if let level = student.standing { levelLine(level).padding(.top, 14) }
        actions.padding(.top, 16)
        if !student.toGrade.isEmpty { ToGradeBox(student: student, open: open).padding(.top, 14) }
        if !student.drafts.isEmpty { ToReturnBox(student: student, model: model).padding(.top, 10) }
        if !student.results.isEmpty { work.padding(.top, 12) }
      }
      .padding(16)
    }
    .scrollIndicators(.hidden)
    .scrollBounceBehavior(.basedOnSize)
    .onScrollGeometryChange(for: Bool.self) {
      $0.contentSize.height - $0.contentOffset.y - $0.containerSize.height > 4
    } action: {
      hasMore = $1
    }
    .overlay(alignment: .bottom) { if hasMore { MoreBelow() } }
  }

  private var actions: some View {
    Beside {
      Button {
        UserDefaults.standard.set(student.id.rawValue, forKey: "td-observe-for")
        UserDefaults.standard.set("observe", forKey: "td-mobile-tab")
      } label: {
        Text("+ Observe").frame(maxWidth: .infinity, minHeight: 28)
      }
      .buttonStyle(.borderedProminent)
      Button {
        open(.profile(student.id))
      } label: {
        Text("Profile").frame(minHeight: 28)
      }
      .buttonStyle(.bordered).tint(.paleButton)
    }
    .fontWeight(.semibold)
    .controlSize(.large)
  }

  private var who: some View {
    HStack(spacing: 12) {
      Beside {
        Avatar(id: student.id.rawValue, initials: student.initials, size: 44)
        Text(student.name).font(.title2.bold()).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
        DesignationBadges(badges: student.badges)
      }
      Image(systemName: "chevron.up.chevron.down").foregroundStyle(Color.quietMark).accessibilityHidden(true)
    }
    .padding(6)
    .padding(.trailing, 8)
    .frame(minHeight: 56)
    .background(Color.inset, in: .rect(cornerRadius: 14))
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
    .accessibilityLabel("\(student.name), All Students")
    .accessibilityAddTraits(.isButton)
  }

  private func levelLine(_ level: Rules.PhoneStanding) -> some View {
    // One under the other at the largest text sizes, so the word never breaks.
    let layout =
      size.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(alignment: .bottom))
    return layout {
      Text(level.word).font(.largeTitle.bold()).foregroundStyle(LevelLook(Int(level.level)).text)
        .lineLimit(1).minimumScaleFactor(0.6)
        .frame(maxWidth: .infinity, alignment: .leading)
      if level.bars > 0 { LevelBars(bars: Int(level.bars), level: Int(level.level)) }
    }
    .accessibilityElement(children: .combine)
  }

  private var work: some View {
    VStack(spacing: 0) {
      ForEach(student.results) { piece in
        Divider()
        Button {
          open(.grade(piece.id, student.id))
        } label: {
          HStack(spacing: 12) {
            Text(piece.title).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            Text(piece.text).fontWeight(.semibold).foregroundStyle(LevelLook(Int(piece.level)).text)
            Chevron()
          }
          .padding(.vertical, 10).frame(minHeight: 50).contentShape(.rect)
        }
        .buttonStyle(CellPress())
      }
      if Int(student.resultCount) > student.results.count {
        Divider()
        Button {
          open(.profile(student.id))
        } label: {
          HStack {
            Text("All \(Int(student.resultCount)) Pieces").foregroundStyle(Color.action)
            Spacer()
            Chevron()
          }
          .frame(minHeight: 50).contentShape(.rect)
        }
        .buttonStyle(CellPress())
      }
    }
  }
}

/// A card whose list runs past its bottom says so, until it is scrolled to the end.
private struct MoreBelow: View {
  var body: some View {
    Text("More Below ↓")
      .font(.caption.weight(.semibold))
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)  // a cue, and VoiceOver skips it: larger, it covers the list
      .foregroundStyle(Color.ink2)
      // Clear of the edge that shows when this card is behind another.
      .padding(.bottom, 14)
      .frame(maxWidth: .infinity, minHeight: 56, alignment: .bottom)
      .background(LinearGradient(colors: [.white.opacity(0), .white, .white], startPoint: .top, endPoint: .bottom))
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// The name row darkens under the finger.
private struct NamePress: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.brightness(configuration.isPressed ? -0.07 : 0)
  }
}

/// Where a card sends the teacher.
enum Stop: Hashable {
  case profile(Door.StudentId)
  case grade(Door.AssessmentId, Door.StudentId)
  case everyone
}

/// A grey box on the card, under a small heading.
private struct Inset<Content: View>: View {
  let title: String
  @ViewBuilder let content: Content

  init(_ title: String, @ViewBuilder content: () -> Content) { (self.title, self.content) = (title, content()) }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(title).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
        .padding(.horizontal, 12).padding(.top, 10)
        .accessibilityAddTraits(.isHeader)
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Color.page, in: .rect(cornerRadius: 12))
  }
}

/// Work that came in or is not in, with Grade or Add Work on each piece (teacher-mobile/grade-photos.ts, studentListHtml).
struct ToGradeBox: View {
  let student: Rules.PhoneCard
  let open: (Stop) -> Void
  @State private var adding: Rules.PhoneToGrade?

  var body: some View {
    Inset("To Grade") {
      ForEach(student.toGrade) { row in
        Beside {
          VStack(alignment: .leading, spacing: 2) {
            Text(row.title).foregroundStyle(Color.ink)
            Text(row.line).font(.subheadline).foregroundStyle(
              row.isMissing ? Color.missing : row.isIn ? Color.handedIn : Color.ink2)
          }
          Spacer(minLength: 8)
          Group {
            if row.isIn {
              Button("Grade") { open(.grade(row.id, student.id)) }.buttonStyle(.borderedProminent)
            } else {
              Button("Add Work", systemImage: "camera") { adding = row }.buttonStyle(.bordered).tint(.paleButton)
            }
          }
          .modifier(RowAction())
        }
        .padding(.horizontal, 12).padding(.vertical, 8).frame(minHeight: 56)
        .accessibilityElement(children: .contain)
      }
    }
    .sheet(item: $adding) { row in AddWorkView(assessment: row.id.rawValue, student: student.id.rawValue) }
  }
}

/// A student's drafts: the grade, a Draft mark, and Return (teacher-mobile/student-card.ts, _toReturnHtml).
struct ToReturnBox: View {
  @Environment(Teacher.self) private var teacher
  let student: Rules.PhoneCard
  let model: StudentsModel
  @State private var asking: (id: Door.AssessmentId, ask: Rules.PhoneReturn)?

  var body: some View {
    Inset("To Return") {
      ForEach(student.drafts) { draft in
        Beside {
          VStack(alignment: .leading, spacing: 2) {
            Text(draft.title).foregroundStyle(Color.ink)
            HStack(spacing: 6) {
              Text("Draft").font(.caption.bold()).foregroundStyle(Color.revise)
              Text(draft.line).font(.subheadline).foregroundStyle(Color.ink2)
            }
          }
          Spacer(minLength: 8)
          Button("Return") { Task { await giveBack(draft.id) } }
            .buttonStyle(.borderedProminent)
            .modifier(RowAction())
            .accessibilityLabel("Return, \(draft.title)")
        }
        .padding(.horizontal, 12).padding(.vertical, 8).frame(minHeight: 56)
      }
    }
    .alert(asking?.ask.question ?? "", isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } })) {
      Button(asking?.ask.button ?? "Return") {
        if let id = asking?.id { Task { await model.returnGrades(teacher, id, for: student.id) } }
      }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(asking?.ask.message ?? "")
    }
  }

  /// A Return of more than the one grade on the card asks first, in the grader's words.
  private func giveBack(_ id: Door.AssessmentId) async {
    if let ask = await model.asks(teacher, id, for: student.id) {
      asking = (id, ask)
    } else {
      await model.returnGrades(teacher, id, for: student.id)
    }
  }
}

/// A button on a row of a box (Grade, Add Work, Return): a capsule in semibold small type, as Apple's in-row buttons
/// are, so the piece's title beside it has room and seldom wraps.
struct RowAction: ViewModifier {
  func body(content: Content) -> some View {
    content.font(.subheadline.weight(.semibold)).buttonBorderShape(.capsule).controlSize(.regular)
  }
}

/// A whole row of a card greys under the finger, as a row of Apple's lists does.
struct CellPress: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .background(Color.ink.opacity(configuration.isPressed ? 0.07 : 0))
      .animation(.easeOut(duration: configuration.isPressed ? 0.05 : 0.25), value: configuration.isPressed)
  }
}
