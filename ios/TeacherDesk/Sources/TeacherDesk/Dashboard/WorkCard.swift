import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// To Grade: its number, or that the work is loading or didn't load.
struct WorkCard: View {
  private enum Part { case number, again }

  let says: Rules.ToGradeCard
  let model: DashboardModel
  let isShort: Bool
  @Environment(\.openURL) private var openURL
  @FocusState private var focus: Part?
  /// Try Again was pressed: it stays while it reads, and the number takes the keyboard from it.
  @State private var isAgain = false

  private var isReading: Bool { says.load == .reading }
  private var hasNumber: Bool { model.canGrade }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if hasNumber {
        CardButton(title: Labels.toGrade, value: says.value, notes: says.notes, spoken: says.spoken, isShort: isShort) {
          model.grade(openURL)
        }
        .focused($focus, equals: .number)
      } else {
        CardLines(title: Labels.toGrade, isShort: isShort) {
          Text(isReading ? Labels.loading : Labels.notLoaded).font(.system(size: Look.textBase, weight: .semibold))
        } bar: {
          EmptyView()
        } notes: {
          EmptyView()
        }
      }
      if says.load == .more {
        // Not in the notice colour: nothing is wrong, and the rest is on its way.
        Text(Labels.loading)
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.text2)
          .padding(.horizontal, Look.space5)
          .padding(.top, -Look.space2)
          .padding(.bottom, Look.space4)
      } else if ![.ready, .off].contains(says.load) {
        again
      }
    }
    .modifier(Paper(isPressable: hasNumber))
    .onChange(of: says.load) {
      if says.load == .ready, focus == .again { focus = .number }
    }
    .spoken(problem ?? (isReading ? Labels.loading : nil))
  }

  private var problem: String? {
    switch says.load {
    case .failed: Labels.notLoaded
    case .partial: Labels.someNotLoaded
    case .reading, .ready, .more, .off: nil
    }
  }

  /// Try Again, after what is missing when the number shows without it.
  @ViewBuilder private var again: some View {
    if isAgain || !isReading {
      Wrapping(across: Look.space2, down: Look.space1) {
        if says.load == .partial {
          Text(Labels.someNotLoaded)
            .font(.system(size: Look.textSm))
            .foregroundStyle(Look.noticeText)
            .frame(height: 20)
        }
        // Not disabled while it reads, which would take the keyboard off it.
        Button(Labels.tryAgain) {
          guard !isReading else { return }
          isAgain = true
          Task { await model.look() }
        }
        .controlSize(.small)
        .opacity(isReading ? 0.45 : 1)
        .focused($focus, equals: .again)
      }
      .padding(.horizontal, Look.space5)
      .padding(.top, -Look.space2)
      .padding(.bottom, Look.space4)
    }
  }
}
