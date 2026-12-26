import SwiftUI
import TeacherKit

/// A line to pick, and what finds it.
struct PickLine: Identifiable {
  let id: String
  let name: String
  /// Beside the name, in grey.
  var detail = ""
  var dot: Color?
  var student: Door.Student?
  var isChosen = false
  /// More words that find it: its heading's.
  var seek = ""
}

struct PickGroup {
  let name: String
  let lines: [PickLine]
}

/// A list to pick from, in a popover: a box that finds a line by part of its name, then the lines (ui/PickList.tsx). From
/// the box ↑ and ↓ light a line and Return picks it, so several can be picked without the mouse.
struct PickList<Foot: View>: View {
  /// "Search tags…"
  let search: String
  let groups: [PickGroup]
  /// Said when there is nothing to pick.
  var none = ""
  var width: CGFloat = 280
  let pick: (PickLine) -> Void
  @ViewBuilder let foot: Foot
  @State private var typed = ""
  @State private var lit: String?
  @FocusState private var isSearching: Bool

  private var found: [PickGroup] {
    let sought = typed.trimmingCharacters(in: .whitespaces)
    guard !sought.isEmpty else { return groups }
    return groups.map { group in
      PickGroup(
        name: group.name,
        lines: group.lines.filter {
          $0.name.localizedStandardContains(sought) || $0.seek.localizedStandardContains(sought)
        })
    }
    .filter { !$0.lines.isEmpty }
  }

  var body: some View {
    let found = found
    let lines = found.flatMap(\.lines)
    VStack(alignment: .leading, spacing: 0) {
      TextField(search, text: $typed)
        .textFieldStyle(.house)
        .controlSize(.small)
        .focused($isSearching)
        .onKeyPress(keys: [.upArrow, .downArrow]) { key in
          step(key.key == .upArrow ? -1 : 1, in: lines)
          return .handled
        }
        .onSubmit { if let line = lines.first(where: { $0.id == lit }) ?? lines.first { pick(line) } }
        .padding([.horizontal, .top], Look.space2)
        .padding(.bottom, Look.space1)
      if groups.allSatisfy(\.lines.isEmpty), !none.isEmpty {
        Text(none).foregroundStyle(Look.text2).padding(.horizontal, Look.space3).padding(.vertical, Look.space2)
      }
      ScrollViewReader { at in
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(found, id: \.name) { group in
              if !group.name.isEmpty {
                Text(group.name)
                  .font(.system(size: Look.textXs, weight: .semibold))
                  .foregroundStyle(Look.text3)
                  .padding(.horizontal, Look.space3)
                  .padding(.bottom, 2)
                  .frame(height: Self.heading, alignment: .bottomLeading)
                  .accessibilityAddTraits(.isHeader)
              }
              ForEach(group.lines) { row($0).id($0.id) }
            }
          }
          .padding(.vertical, Look.space1)
        }
        .frame(height: min(300, height(of: found) + 2 * Look.space1))
        .onChange(of: lit) { if let lit { at.scrollTo(lit) } }
      }
      foot.padding(Look.space2)
    }
    .font(.system(size: Look.textSm))
    .frame(width: width)
    .onAppear { isSearching = true }
    .onChange(of: typed) { lit = nil }
    // The keyboard stays in the box, so VoiceOver is told the line it is on.
    .spoken(lines.first { $0.id == lit }?.name)
  }

  private static var heading: CGFloat { 26 }
  private static var line: CGFloat { 28 }

  private func height(of groups: [PickGroup]) -> CGFloat {
    groups.reduce(0) { $0 + CGFloat($1.lines.count) * Self.line + ($1.name.isEmpty ? 0 : Self.heading) }
  }

  private func step(_ by: Int, in lines: [PickLine]) {
    guard !lines.isEmpty else { return }
    let from = lines.firstIndex { $0.id == lit } ?? (by > 0 ? -1 : lines.count)
    lit = lines[max(0, min(lines.count - 1, from + by))].id
  }

  private func row(_ line: PickLine) -> some View {
    let isLit = line.id == lit
    return Button {
      pick(line)
    } label: {
      HStack(spacing: Look.space2) {
        Text(line.isChosen ? "✓" : "").frame(width: 12, alignment: .leading)
        if let dot = line.dot { Circle().fill(dot).frame(width: 8, height: 8) }
        Text(line.name).lineLimit(1)
        Spacer(minLength: 0)
        Text(line.detail).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).lineLimit(1)
      }
      .fontWeight(line.isChosen ? .semibold : .regular)
      .foregroundStyle(line.isChosen ? Look.link : Look.text)
      .padding(.horizontal, Look.space3)
      .frame(height: Self.line)
      .background(isLit ? Look.overlayHover : .clear)
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { if $0 { lit = line.id } }
    .accessibilityAddTraits(line.isChosen ? .isSelected : [])
  }
}

extension PickList where Foot == EmptyView {
  init(
    search: String, groups: [PickGroup], none: String = "", width: CGFloat = 280, pick: @escaping (PickLine) -> Void
  ) {
    self.init(search: search, groups: groups, none: none, width: width, pick: pick) { EmptyView() }
  }
}

/// Something picked, with an × that takes it off when it can go (ui/PickedChip.tsx).
struct PickedChip: View {
  let name: String
  var dot: Color?
  /// One with a picture has an edge too.
  var student: Door.Student?
  var isLink = false
  /// Opens the list it was picked from.
  var press: (() -> Void)?
  let remove: (() -> Void)?
  @State private var isOverRemove = false

  init(
    name: String, dot: Color? = nil, student: Door.Student? = nil, isLink: Bool = false, press: (() -> Void)? = nil,
    remove: (() -> Void)?
  ) {
    (self.name, self.dot, self.student, self.isLink) = (name, dot, student, isLink)
    (self.press, self.remove) = (press, remove)
  }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
    return HStack(spacing: student == nil ? 5 : 6) {
      if let student { StudentPicture(student: student, isSmall: true) }
      if let dot { Circle().fill(dot).frame(width: 8, height: 8) }
      if let press {
        Button(action: press) { words }.buttonStyle(.bare)
      } else {
        words
      }
      if let remove {
        Button(action: remove) {
          Image(systemName: "xmark").font(.system(size: 10, weight: .medium))
            .foregroundStyle(isOverRemove ? Look.text : isLink ? Look.link : Look.text3)
            .frame(width: 22, height: 22)
            .background(isOverRemove ? Look.overlayPressed : .clear, in: .rect(cornerRadius: Look.radiusXs))
            .contentShape(.rect)
        }
        .buttonStyle(.bare)
        .onHover { isOverRemove = $0 }
        .help("\(Shared.remove) \(name)")
        .accessibilityLabel("\(Shared.remove) \(name)")
      }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(isLink ? Look.link : student == nil ? Look.text2 : Look.text)
    .padding(.leading, student == nil ? 9 : Look.space1)
    .padding(.trailing, remove == nil ? 9 : 2)
    .frame(height: 26)
    .background(isLink ? Look.activeLight : student == nil ? Look.overlayHover : Look.surface, in: shape)
    .overlay { if student != nil { shape.strokeBorder(Look.border) } }
  }

  private var words: some View { Text(name).lineLimit(1).frame(maxWidth: 260).fixedSize() }
}

/// "+ Tag": opens a list. Dashed, so it is not taken for something picked (ui/AddChip.tsx).
struct AddChip: View {
  let name: String
  var spoken: String?
  let press: () -> Void

  init(name: String, spoken: String? = nil, press: @escaping () -> Void) {
    (self.name, self.spoken, self.press) = (name, spoken, press)
  }

  var body: some View {
    Button(action: press) { AddChipFace(words: "+ \(name)") }
      .buttonStyle(.bare)
      .fixedSize()
      .accessibilityLabel(spoken ?? name)
  }
}

/// How it looks, for a menu of the same kind too. `isChosen`: `words` are what was chosen from it, in place of its name.
struct AddChipFace: View {
  let words: String
  var isChosen = false
  var hasArrow = false
  @State private var isOver = false

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
    HStack(spacing: 6) {
      Text(words)
      if hasArrow { Text("▾").font(.system(size: Look.textXs)).foregroundStyle(Look.text3).accessibilityHidden(true) }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(isChosen ? Look.text : Look.link)
    .padding(.horizontal, 9)
    .frame(height: 26)
    .background(isOver ? Look.overlayHover : .clear, in: shape)
    .background(isChosen ? Look.surface : .clear, in: shape)
    .overlay {
      shape.strokeBorder(
        isChosen ? Look.border : Look.border2, style: StrokeStyle(lineWidth: 1, dash: isChosen ? [] : [3]))
    }
    .contentShape(.rect)
    .onHover { isOver = $0 }
  }
}
