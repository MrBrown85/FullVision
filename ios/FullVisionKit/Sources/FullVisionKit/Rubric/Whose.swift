import SwiftUI

/// Whose each row's mark is on returned pair or group work (s/row-owner.ts): a teacher can mark some rows for each
/// student and the rest once for the group.
public enum Whose: Sendable {
  case you, group
}

/// What the line under a row's name says. The default speaks to a student; the teacher's reads about someone else.
public struct WhoseWords: Equatable, Sendable {
  public var you: String
  public var group: String
  public var markedForYou: String
  public var markedForGroup: String

  public init(you: String, group: String, markedForYou: String, markedForGroup: String) {
    (self.you, self.group, self.markedForYou, self.markedForGroup) = (you, group, markedForYou, markedForGroup)
  }

  public static let student = WhoseWords(
    you: "You", group: "Your Group", markedForYou: "Marked for you", markedForGroup: "Marked for your group")
}

/// The line under a row's name: You, or Your Group.
public struct WhoseLine: View {
  let whose: Whose?
  let words: WhoseWords

  public init(whose: Whose?, words: WhoseWords = .student) { (self.whose, self.words) = (whose, words) }

  public var body: some View {
    if let whose {
      Label(whose == .you ? words.you : words.group, systemImage: whose == .you ? "person" : "person.2")
        .font(.subheadline)
        .foregroundStyle(Color.ink2)
        .accessibilityLabel(whose == .you ? words.markedForYou : words.markedForGroup)
    }
  }
}
