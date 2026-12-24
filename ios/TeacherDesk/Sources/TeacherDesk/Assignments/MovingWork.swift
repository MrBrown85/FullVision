import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

/// What is dragged, by its grip: a card, or a module's folder.
enum MovedWork: Equatable {
  /// `isLoose`: in no module, so another like it can be dropped on it to make one.
  case work(Door.AssessmentId, isLoose: Bool)
  case module(Door.ModuleId)

  /// Its own kind, so text dragged onto the page moves nothing.
  static let type = UTType(importedAs: "ca.fullvision.moved-work")
}

/// Where it would land: beside a card or a folder, into a folder, or onto a card to make a module of the two.
struct Landing: Equatable {
  enum Place: Equatable { case card(Door.AssessmentId), folder(String) }
  enum How { case before, after, into, stack }
  let on: Place
  let how: How
}

/// What a card or a folder is dragged by. A drag begun anywhere else moves nothing.
struct Grip: View {
  let moved: MovedWork
  let model: AssignmentsModel

  var body: some View {
    Image(systemName: "line.3.horizontal")
      .imageScale(.small)
      .foregroundStyle(Look.text3)
      .frame(width: 18, height: 22)
      .contentShape(.rect)
      .help(Rules.AssignmentsLabels.drag)
      .pointerStyle(.grabIdle)
      .onDrag {
        model.moved = moved
        let item = NSItemProvider()
        item.registerDataRepresentation(for: MovedWork.type, visibility: .ownProcess) { done in
          done(Data(), nil)
          return nil
        }
        return item
      }
      .accessibilityHidden(true)  // Move Up, Move Down and Move To… do the same.
  }
}

/// The blue line where something dragged would go.
struct LandingLine: ViewModifier {
  let how: Landing.How?

  func body(content: Content) -> some View {
    content
      .overlay(alignment: .top) { if how == .before { line.offset(y: -7) } }
      .overlay(alignment: .bottom) { if how == .after { line.offset(y: 7) } }
  }

  private var line: some View { Capsule().fill(Look.active).frame(height: 3) }
}

/// Over a card: its top half is before it, and its bottom half after. Held over the middle of a loose one, the two make a
/// module.
struct CardDrop: DropDelegate {
  let card: Rules.WorkCard
  let isLoose: Bool
  let height: CGFloat
  let model: AssignmentsModel

  func validateDrop(info: DropInfo) -> Bool {
    if case .work = model.moved { model.shown?.isNarrowed == false } else { false }
  }

  func dropUpdated(info: DropInfo) -> DropProposal? {
    guard case .work(let id, let isOwnLoose) = model.moved, id != card.id else {
      model.land(on: nil)
      return DropProposal(operation: .cancel)
    }
    let part = info.location.y / max(height, 1)
    let isMiddle = part > 1 / 3 && part < 2 / 3
    let how: Landing.How = isMiddle && isLoose && isOwnLoose ? .stack : part < 0.5 ? .before : .after
    model.land(on: Landing(on: .card(card.id), how: how))
    return DropProposal(operation: .move)
  }

  func dropExited(info: DropInfo) { model.land(on: nil) }
  func performDrop(info: DropInfo) -> Bool { model.drop() }
}

/// Over a folder: a card goes into it, and a folder before or after it.
struct FolderDrop: DropDelegate {
  let folder: Rules.WorkFolder
  let model: AssignmentsModel

  func validateDrop(info: DropInfo) -> Bool { model.moved != nil && model.shown?.isNarrowed == false }

  func dropUpdated(info: DropInfo) -> DropProposal? {
    switch model.moved {
    case .work: model.land(on: Landing(on: .folder(folder.key), how: .into))
    case .module(let id) where id.rawValue != folder.key && !folder.isUngrouped:
      model.land(on: Landing(on: .folder(folder.key), how: info.location.y < 60 ? .before : .after))
    default:
      model.land(on: nil)
      return DropProposal(operation: .cancel)
    }
    return DropProposal(operation: .move)
  }

  func dropExited(info: DropInfo) { model.land(on: nil) }
  func performDrop(info: DropInfo) -> Bool { model.drop() }
}

extension AssignmentsModel {
  /// How long a card is held over another before the two would make a module, so passing over one makes nothing.
  private static let hold = Duration.milliseconds(300)

  func land(on next: Landing?) {
    guard next != landing, next != holding?.over else { return }
    holding?.wait.cancel()
    holding = nil
    guard let next, next.how == .stack else { return landing = next }
    let wait = Task { [weak self] in
      try? await Task.sleep(for: Self.hold)
      if !Task.isCancelled { self?.landing = next }
    }
    holding = Holding(over: next, wait: wait)
  }

  func drop() -> Bool {
    let (moved, landing) = (moved, landing)
    holding?.wait.cancel()
    (self.moved, self.landing, holding) = (nil, nil, nil)
    guard let moved, let landing else { return false }
    let door = desk.door
    inTurn { [self] in
      switch (moved, landing.on) {
      case (.work(let id, _), .card(let on)):
        if landing.how == .stack {
          made = (try? await door.stackWork(classId, one: id, other: on)) ?? nil
        } else {
          try? await door.moveWorkBeside(classId, id: id, beside: on, isAfter: landing.how == .after)
        }
      case (.work(let id, _), .folder(let key)):
        let module = key == Rules.WorkFolder.ungrouped ? nil : Door.ModuleId(rawValue: key)
        try? await door.moveWorkTo(classId, ids: [id], moduleId: module)
      case (.module(let id), .folder(let key)):
        let others = (shown?.folders ?? []).map(\.key).filter { $0 != id.rawValue }
        guard let at = others.firstIndex(of: key) else { return }
        try? await door.moveModule(classId, id: id, place: Double(at + (landing.how == .after ? 1 : 0)))
      case (.module, .card): break
      }
    }
    return true
  }
}

/// A card held over another, waiting to be let go there.
struct Holding {
  let over: Landing
  let wait: Task<Void, Never>
}
