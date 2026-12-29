import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// A file on a student, to drag to another, move by a menu, set For another assessment or take off.
struct PlacedFile: View {
  let file: Rules.FileShown
  let spot: Rules.SpotShown
  let row: Rules.WorkRow
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  let hasPicture: Bool

  var body: some View {
    Group {
      if hasPicture {
        // In a card there is no room for the ways beside the name.
        VStack(alignment: .leading, spacing: 0) {
          HStack(spacing: Look.space2) {
            words
            Spacer(minLength: 0)
            TakeOff(id: file.id, name: file.name, model: model)
          }
          ways
        }
      } else {
        HStack(spacing: Look.space2) {
          SeeFile(id: file.id, name: file.name, model: model)
          words
          Spacer(minLength: 0)
          ways
          TakeOff(id: file.id, name: file.name, model: model)
        }
      }
    }
    .padding(.horizontal, Look.space1)
    .padding(.vertical, 2)
    .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
    .background {
      RoundedRectangle(cornerRadius: Look.radiusSm).fill(Look.activeLight).strokeBorder(Look.dividerMedium)
    }
    .modifier(Glides(id: file.id))
    .onDrag { WorkDrop.hold(file.id, from: row.studentId, in: model) }
  }

  private var words: some View {
    HStack(spacing: Look.space2) {
      Text(file.name).font(.system(size: Look.textSm)).lineLimit(1).help(file.name)
      Text(file.pages).font(.system(size: Look.textXs)).foregroundStyle(Look.text3).fixedSize()
    }
  }

  private var ways: some View {
    HStack(spacing: Look.space2) {
      if row.forChoices.count > 1 { forWhich }
      HouseMenu(Labels.moveTo) {
        ForEach(shown.page.rows.filter { $0.studentId != row.studentId }, id: \.key) { other in
          Button(other.className.isEmpty ? other.name : "\(other.name) · \(other.className)") {
            model.act { [file] in try await $0.fileDid(.move, fileId: file.id, to: other.studentId.rawValue) }
          }
        }
      }
      .menuKind(.quiet).controlSize(.small).fixedSize()
      .accessibilityLabel("\(Labels.moveTo) \(file.name)")
    }
  }

  private var forWhich: some View {
    HStack(spacing: Look.space1) {
      Text(Labels.for).font(.system(size: Look.textXs)).foregroundStyle(Look.text3).accessibilityHidden(true)
      HousePicker(
        Labels.for,
        selection: Binding {
          spot.assessmentId
        } set: { to in
          model.act { [file] in try await $0.fileDid(.setFor, fileId: file.id, to: to.rawValue) }
        }
      ) { ForEach(row.forChoices, id: \.id) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      .controlSize(.small)
      .frame(maxWidth: 190)
      .accessibilityLabel("Which assessment \(file.name) is for")
    }
  }
}

/// A file goes to its new place from its old one.
private struct Glides: ViewModifier {
  let id: String
  @Environment(\.filesGlide) private var files

  func body(content: Content) -> some View {
    if let files {
      content.matchedGeometryEffect(id: id, in: files, properties: .position).transition(.identity)
    } else {
      content.transition(.opacity)
    }
  }
}

extension EnvironmentValues {
  @Entry var filesGlide: Namespace.ID?
}
