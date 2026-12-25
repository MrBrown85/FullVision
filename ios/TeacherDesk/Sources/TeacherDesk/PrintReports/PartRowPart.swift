import SwiftUI
import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// The room of one row.
struct PartRoom: ViewModifier {
  func body(content: Content) -> some View {
    content.padding(.horizontal, 10).padding(.vertical, 5).frame(minHeight: 34)
  }
}

/// A part's own picture, blue while the part is on.
struct PartPicture: View {
  let drawing: Drawing
  let isOn: Bool

  var body: some View {
    drawing
      .foregroundStyle(isOn ? Look.onFill : Look.text2)
      .frame(width: 20, height: 20)
      .background(isOn ? Look.active : Look.surface2, in: .rect(cornerRadius: 5))
  }
}

struct OnOff: View {
  let name: String
  let isOn: Bool
  let turn: (Bool) -> Void

  var body: some View {
    Toggle(name, isOn: Binding(get: { isOn }, set: turn)).labelsHidden().toggleStyle(.houseSwitch).controlSize(.mini)
      .overlay { face.allowsHitTesting(false).accessibilityHidden(true) }
  }

  /// A part's switch is a darker grey while off than the house's, and its knob has a shadow (Panel.module.css).
  private var face: some View {
    Capsule()
      .fill(isOn ? Look.active : Look.border2)
      .overlay(alignment: isOn ? .trailing : .leading) {
        Circle().fill(Look.onFill).shaded(Look.shadowSm).padding(2).aspectRatio(1, contentMode: .fit)
      }
      .animation(Look.easeOut(Look.durationMicro), value: isOn)
  }
}

/// Takes a part let go on this one.
struct MovedPart: ViewModifier {
  let part: Rules.PartShown
  let model: PrintReportsModel
  @State private var isOver = false

  func body(content: Content) -> some View {
    content
      .overlay(alignment: .top) { if isOver { Capsule().fill(Look.active).frame(height: 3).offset(y: -2) } }
      .dropDestination(for: String.self) { dropped, _ in
        dropped.first.map { model.move($0, onto: part.key) } ?? false
      } isTargeted: {
        isOver = $0 && part.canMove
      }
  }
}

/// One part: its picture, its name with what is different about it, its switch, and its choices.
struct PartRow: View {
  let part: Rules.PartShown
  let isOn: Bool
  @Binding var isOpen: Bool
  let model: PrintReportsModel
  let onPart: FocusState<Rules.PartKey?>.Binding
  /// It is being switched off.
  var goes: () -> Void = {}

  private var key: String { part.key.rawValue }
  private var opens: Bool { !part.options.isEmpty || part.lines != nil || part.canChoose || !part.editWords.isEmpty }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 9) {
        picture
        VStack(alignment: .leading, spacing: 0) {
          Button(action: press) {
            HStack(spacing: Look.space1) {
              Text(part.name).fontWeight(.medium).multilineTextAlignment(.leading)
              if isOn, opens { Drawing.chevronSmall.rotationEffect(.degrees(isOpen ? 0 : -90)) }
            }
            .contentShape(.rect)
          }
          .buttonStyle(.bare)
          .help(!isOn ? PrintWords.addTip : opens ? "" : PrintWords.showTip)
          note
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        if part.canTurn {
          OnOff(name: part.name, isOn: isOn) { isTurnedOn in
            if !isTurnedOn { goes() }
            model.does("turnPart", key, "\(isTurnedOn)")
          }
        }
      }
      .modifier(PartRoom())
      .overlay(alignment: .leading) {
        if !part.changedFor.isEmpty {
          Circle().fill(Look.active).frame(width: 6, height: 6).help(part.changedFor)
            .accessibilityLabel(part.changedFor)
            .padding(.leading, 2)
        }
      }
      if isOn, opens, isOpen { PartOptions(part: part, model: model) }
    }
    .contentShape(.rect)
    .onHover { model.does("lightPart", $0 ? key : "") }
  }

  /// What a part is held by, to move it.
  @ViewBuilder private var picture: some View {
    let picture = PartPicture(drawing: Drawing(part.key), isOn: isOn)
    if part.canMove {
      picture
        .contentShape(.rect)
        .pointerStyle(.grabIdle)
        .draggable(key)
        .focusable()
        .focused(onPart, equals: part.key)
        .onKeyPress(.upArrow) { step("-1") }
        .onKeyPress(.downArrow) { step("1") }
        .help(PrintWords.dragTip)
        .accessibilityElement()
        .accessibilityLabel(part.name)
        .accessibilityHint(PrintWords.dragTip)
        .accessibilityAdjustableAction { _ = step($0 == .increment ? "1" : "-1") }
    } else {
      picture
    }
  }

  private func step(_ by: String) -> KeyPress.Result {
    model.does("stepPart", key, by)
    return .handled
  }

  private func press() {
    if !isOn {
      model.does("turnPart", key, "true")
    } else if opens {
      isOpen.toggle()
    } else {
      model.does("findPart", key)
    }
  }

  @ViewBuilder private var note: some View {
    Group {
      if !part.without.isEmpty {
        HStack(spacing: Look.space1) {
          Text("\(part.without) ·").foregroundStyle(Look.score2Text)
          GoButton(Labels.writeThem) { model.does("writeThem") }
        }
      } else if !part.note.isEmpty {
        Text(part.note).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
      }
    }
    .font(.system(size: Look.textXs))
  }
}
