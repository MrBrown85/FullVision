import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// A stack spread where it stood: a page for each piece of work, the oldest first, then who has sent none
/// (features/dashboard/web/OpenStack.tsx).
struct OpenStack: View {
  let says: Rules.StackShown
  let opened: Rules.OpenStackShown
  let height: CGFloat
  let row: RowModel

  /// How tall a page is in the room there is.
  private var tall: CGFloat { max(80, min(173, height - 204)) }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: 10) {
        Button {
          row.page.openWall(says.assessmentId)
        } label: {
          UnderlinedWords(words: says.title)
        }
        .buttonStyle(.plain)
        .font(.system(size: Look.textMd, weight: .bold))
        .foregroundStyle(Look.text)
        .pointerStyle(.link)
        Spacer(minLength: 0)
        CloseButton { row.open(nil) }
      }
      HStack(alignment: .top, spacing: 14) {
        ForEach(opened.pages, id: \.studentId) { says in
          // The first has the keyboard as the stack opens.
          WorkPage(
            says: says, assessmentId: self.says.assessmentId, tall: tall,
            asked: says.studentId == opened.pages.first?.studentId ? 1 : 0, row: row)
        }
        if !opened.notIn.isEmpty { notIn }
      }
    }
    .padding(EdgeInsets(top: Look.space3, leading: Look.space4, bottom: Look.space4, trailing: Look.space4))
    .background(Look.bg, in: .rect(cornerRadius: Look.radius))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(says.title)
  }

  /// The heading opens Roll Call on the assessment.
  private var notIn: some View {
    VStack(alignment: .leading, spacing: 10) {
      Button {
        row.showRoll(on: says.assessmentId)
      } label: {
        HStack(spacing: Look.space1) {
          UnderlinedWords(words: Labels.notIn).fontWeight(.bold)
          Text("\(opened.notIn.count)").fontWeight(.semibold).foregroundStyle(Look.text2)
        }
        .font(.system(size: Look.textBase))
      }
      .buttonStyle(.plain)
      ScrollView {
        Wrapping(across: Look.space2, down: Look.space2) {
          ForEach(opened.notIn) { student in
            NotInMenu(spoken: student.name) {
              row.markOnPaper(student.id, on: says.assessmentId)
            } scan: {
              row.gradeFromRoll(student.id, on: says.assessmentId)
            } label: {
              Text(student.shortName)
                .font(.system(size: Look.textSm, weight: .semibold))
                .foregroundStyle(Look.text)
                .padding(.horizontal, 10)
                .frame(height: 30)
                .background(Look.surface, in: .capsule)
                .overlay { Capsule().strokeBorder(Look.text3, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])) }
                .contentShape(.capsule)
            }
          }
        }
        .padding(1)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .frame(width: 196)
    .frame(maxHeight: tall + 50, alignment: .top)
    .padding(.leading, 18)
    .overlay(alignment: .leading) { Look.dividerStrong.frame(width: 1) }
    .padding(.leading, 6)
  }
}

/// One piece of work. A press grades it, then the rest of the stack.
private struct WorkPage: View {
  let says: Rules.PageShown
  let assessmentId: Door.AssessmentId
  let tall: CGFloat
  let asked: Int
  let row: RowModel
  @State private var isOver = false
  /// Only a page in view asks for its picture.
  @State private var isSeen = false

  var body: some View {
    let wide = tall * 0.767
    Button {
      row.grade(says.studentId, in: assessmentId)
    } label: {
      VStack(alignment: .leading, spacing: 5) {
        WorkFace(assessmentId: assessmentId, sheet: says.sheet, name: says.name, isSeen: isSeen, pictures: row.pictures)
          .frame(width: wide, height: tall)
          .modifier(SheetEdge(isOver: isOver))
          .overlay(alignment: .topTrailing) { if !says.pages.isEmpty { pages } }
        Text(says.name).font(.system(size: Look.textBase, weight: .semibold))
        Text(when).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      .lineLimit(1)
      .frame(width: max(wide, 128), alignment: .leading)
      .contentShape([.interaction, .focusEffect], .rect(cornerRadius: Look.radiusXs))
    }
    .buttonStyle(.plain)
    .lands(asked) { row.grade(says.studentId, in: assessmentId) }
    .onScrollVisibilityChange(threshold: 0.01) { isSeen = $0 }
    .onHover { isOver = $0 }
    .help(says.name)
    .accessibilityLabel(says.spoken)
  }

  private var pages: some View {
    Text(says.pages)
      .font(.system(size: Look.textXs, weight: .semibold))
      .padding(.horizontal, 7)
      .padding(.vertical, 1)
      .background(Look.surface, in: .capsule)
      .overlay { Capsule().strokeBorder(Look.dividerHeavy) }
      .padding(7)
  }

  /// "Thu 1:05 pm · Late"
  private var when: AttributedString {
    var words = AttributedString(says.sent)
    guard says.isLate else { return words }
    var late = AttributedString(Labels.late)
    late.foregroundColor = Look.score2Text
    late.font = .system(size: Look.textSm, weight: .semibold)
    if !says.sent.isEmpty { words += AttributedString(" · ") }
    return words + late
  }
}

/// The name of someone with nothing in, and what can be done about it. Missing is not here: it can change a grade.
struct NotInMenu<Name: View>: View {
  let spoken: String
  let paper: () -> Void
  let scan: () -> Void
  @ViewBuilder let label: Name

  var body: some View {
    Menu {
      Button(Labels.onPaper, action: paper)
      Button(Labels.addScan, action: scan)
    } label: {
      label
    }
    .menuStyle(.button)
    .buttonStyle(.plain)
    .menuIndicator(.hidden)
    .help(spoken)
    .accessibilityLabel(spoken)
  }
}
