import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The assessments work can be added to: press one, or drop files on it. A place to drop is dashed, and nothing else on
/// the page is (features/dashboard/web/Targets.tsx).
struct WorkPlaces: View {
  let inbox: Rules.InboxShown
  let row: RowModel
  /// Files are held: Another Assessment can't take them.
  let isForFiles: Bool
  /// Nil when they are always here.
  var close: (() -> Void)?
  @FocusState private var first: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        Text(Labels.addWorkFor).font(.system(size: Look.textLg, weight: .semibold)).foregroundStyle(Look.link)
        Text(row.said).font(.system(size: Look.textSm, weight: .semibold))
        Spacer(minLength: 0)
        if let close { CloseButton(press: close) }
      }
      if inbox.targets.isEmpty { Text(Labels.noneTaking).font(.system(size: Look.textBase)) }
      ScrollView {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 132), spacing: Look.space3)], spacing: Look.space3) {
          ForEach(inbox.targets, id: \.assessmentId) { target in
            Button {
              row.add(to: target.assessmentId)
            } label: {
              PlaceFace(title: target.title, under: target.notIn, isOver: row.overPlace == target.assessmentId)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(target.spoken)
            .focused($first, equals: target.assessmentId == inbox.targets.first?.assessmentId)
            .onGeometryChange(for: CGRect.self) {
              $0.frame(in: .named(InboxTile.name))
            } action: {
              row.places[target.assessmentId] = $0
            }
          }
          if !isForFiles {
            Button {
              row.page.openAssignments()
            } label: {
              PlaceFace(title: Labels.anotherAssessment, plus: true)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Labels.anotherAssessment)
          }
        }
        .padding(6)
      }
    }
    .padding(.top, Look.space3)
    .onAppear { if close != nil { first = true } }
    .spoken(row.said.isEmpty ? nil : row.said)
  }
}

private struct PlaceFace: View {
  let title: String
  var under = ""
  var isOver = false
  var plus = false
  @State private var isPointed = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 10)
    let isLit = isOver || isPointed
    VStack(spacing: Look.space2) {
      if plus { Text(verbatim: "+").font(.system(size: Look.text2xl)) }
      Text(title).font(.system(size: Look.textBase, weight: .bold)).lineLimit(3)
      if !under.isEmpty {
        Text(under).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
      }
    }
    .multilineTextAlignment(.center)
    .padding(Look.space3)
    .frame(maxWidth: .infinity, minHeight: 92)
    .background(isLit ? Look.activeLight : Look.bg, in: shape)
    .overlay {
      shape.strokeBorder(
        isLit ? Look.activeFill : Look.text3, style: StrokeStyle(lineWidth: 2, dash: isLit ? [] : [6, 4]))
    }
    .contentShape(shape)
    .scaleEffect(isOver && !isStill ? 1.04 : 1)
    .animation(.easeOut(duration: Look.motionFast), value: isOver)
    .onHover { isPointed = $0 }
  }
}

/// ×, which Escape presses too.
struct CloseButton: View {
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      Image(systemName: "xmark")
        .font(.system(size: 11, weight: .semibold))
        .frame(width: 24, height: 24)
        .contentShape(.rect)
    }
    .buttonStyle(.borderless)
    .keyboardShortcut(.cancelAction)
    .help(Labels.close)
    .accessibilityLabel(Labels.close)
  }
}
