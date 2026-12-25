import SwiftUI
import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// The line above the pages: how they will print, and how they are shown.
struct CanvasHead: View {
  let state: Rules.PrintPageState
  let model: PrintReportsModel
  let isNarrow: Bool

  var body: some View {
    // The tools at the end of the line, or on one of their own under it.
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space3) {
        steps
        line.fixedSize()
        Spacer(minLength: 0)
        tools
      }
      VStack(alignment: .leading, spacing: Look.space1) {
        HStack(spacing: Look.space3) {
          steps
          line
          Spacer(minLength: 0)
        }
        tools.frame(maxWidth: .infinity, alignment: .trailing)
      }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space1)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 0.5) }
  }

  @ViewBuilder private var steps: some View {
    if state.view == .one, !isNarrow { StepButtons(state: state, model: model) }
  }

  private var tools: some View {
    HStack(spacing: Look.space2) {
      zoom
      if model.copyId.isEmpty {
        choice(Labels.paper, state.paper.rawValue, [("letter", Labels.letter), ("legal", Labels.legal)]) {
          model.does("paper", $0)
        }
      }
      choice(Labels.view, state.view.rawValue, [("one", Labels.oneStudent), ("all", Labels.everyone)]) {
        model.does("view", $0)
      }
      Button(model.isHidden ? Labels.showPanels : Labels.hidePanels) { model.isHidden.toggle() }
    }
    .controlSize(.small)
  }

  private var line: some View {
    Group {
      if model.copyId.isEmpty {
        if state.tooLong.isEmpty {
          Text(state.line)
        } else {
          Text("\(state.line)\(Text(" · \(state.tooLong)").foregroundStyle(Look.score2Text))")
        }
      } else {
        Text(model.copyPaper == .legal ? PrintWords.loadLegal : PrintWords.loadLetter)
      }
    }
    .font(.system(size: Look.textSm, weight: .semibold))
    .foregroundStyle(Look.score3Text)
  }

  private var zoom: some View {
    HStack(spacing: 0) {
      step("−", Labels.zoomOut, state.zoomOut)
      Menu {
        ForEach(state.zooms, id: \.id) { zoom in
          Toggle(
            zoom.name,
            isOn: Binding {
              zoom.id == state.zoom
            } set: { _ in
              model.does("zoom", zoom.id)
            })
        }
      } label: {
        HStack(spacing: 5) {
          // As wide as its longest choice, so nothing beside it moves.
          Text(state.zoomName).font(.system(size: Look.textSm, weight: .semibold)).frame(minWidth: 78)
          Drawing.chevronSmall
        }
        .padding(.horizontal, Look.space1)
        .foregroundStyle(Look.text2)
        .contentShape(.rect)
      }
      .menuStyle(.button)
      .buttonStyle(.bare)
      .menuIndicator(.hidden)
      .fixedSize()
      .accessibilityLabel("\(Labels.zoom): \(state.zoomName)")
      step("+", Labels.zoomIn, state.zoomIn)
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
  }

  private func step(_ sign: String, _ name: String, _ to: String) -> some View {
    Button {
      model.does("zoom", to)
    } label: {
      Text(sign)
        .font(.system(size: Look.textBase, weight: .semibold))
        .foregroundStyle(Look.text2)
        .frame(width: 30, height: 26)
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityLabel(name)
    .help(name)
    .disabled(to.isEmpty)
    .opacity(to.isEmpty ? 0.35 : 1)
  }

  private func choice(
    _ name: String, _ chosen: String, _ choices: [(id: String, name: String)], _ choose: @escaping (String) -> Void
  ) -> some View {
    Segments(name, selection: Binding(get: { chosen }, set: choose)) {
      ForEach(choices, id: \.id) { Text($0.name).tag($0.id) }
    }
    .labelsHidden()
    .fixedSize()
  }
}

/// Previous and Next Student. They stop at both ends.
struct StepButtons: View {
  let state: Rules.PrintPageState
  let model: PrintReportsModel

  var body: some View {
    HStack(spacing: Look.space1) {
      arrow(Labels.previousStudent, "-1", isOn: state.canBack, turned: 180)
      arrow(Labels.nextStudent, "1", isOn: state.canNext, turned: 0)
    }
  }

  private func arrow(_ name: String, _ by: String, isOn: Bool, turned: Double) -> some View {
    Button {
      if isOn { model.does("step", by) }
    } label: {
      Drawing.next.rotationEffect(.degrees(turned)).frame(width: 18, height: 14)
    }
    .buttonStyle(.quiet)
    .padding(5)
    .foregroundStyle(Look.text2)
    .opacity(isOn ? 1 : 0.35)
    .accessibilityLabel(name)
    .help(name)
    .onKeyPress(.leftArrow) { step("-1", state.canBack) }
    .onKeyPress(.rightArrow) { step("1", state.canNext) }
    .accessibilityHint(isOn ? "" : "dimmed")
  }

  private func step(_ by: String, _ isOn: Bool) -> KeyPress.Result {
    if isOn { model.does("step", by) }
    return .handled
  }
}
