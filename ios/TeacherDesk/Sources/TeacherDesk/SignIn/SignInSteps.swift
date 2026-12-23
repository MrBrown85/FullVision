import AuthenticationServices
import Foundation
import Observation
import TeacherKit

/// The sign-in screen: which card shows, what is typed, what each step came to and the words for it (the web's are in
/// data-api/signIn.ts). Passwords stay in the forms.
@MainActor @Observable
final class SignInSteps {
  enum Card: Equatable { case signIn, signUp, inbox }

  /// The server allows one email a minute.
  private static let resendWait: TimeInterval = 60
  static let shortest = 6

  private(set) var card: Card
  private(set) var problem: String?
  private(set) var news: String?
  /// A form is waiting for its answer.
  private(set) var isBusy = false
  private(set) var isAskingGoogle = false
  /// When the confirmation email may be sent again.
  private(set) var resendAt = Date.distantPast
  var email: String
  var name = ""

  private weak var desk: Desk?
  private var auth: Auth? { desk?.account.auth }
  private var address: String { email.trimmingCharacters(in: .whitespacesAndNewlines) }
  private var fullName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

  init(_ desk: Desk, card: Card = .signIn, email: String = "") {
    self.desk = desk
    self.card = card
    self.email = email
  }

  func show(_ card: Card, problem: String? = nil, news: String? = nil) {
    self.card = card
    say(problem: problem, news: news)
  }

  func canSignIn(_ password: String) -> Bool { !isBusy && !address.isEmpty && !password.isEmpty }

  func canCreate(_ password: String, _ again: String) -> Bool {
    !isBusy && !fullName.isEmpty && !address.isEmpty && !password.isEmpty && !again.isEmpty
  }

  func signIn(_ password: String) async {
    guard let auth, canSignIn(password) else { return }
    await working {
      do throws(Auth.Problem) {
        await self.enter(try await auth.signIn(email: self.address, password: password))
      } catch {
        guard error.code == "email_not_confirmed" else { return self.say(problem: error.message) }
        self.resendAt = .distantPast
        self.show(.inbox, problem: "Your email isn't confirmed yet. Open the link we sent, or send a new one.")
      }
    }
  }

  func createAccount(_ password: String, _ again: String) async {
    guard let auth, canCreate(password, again) else { return }
    guard password.count >= Self.shortest else {
      return say(problem: "Use at least \(Self.shortest) characters for your password.")
    }
    guard password == again else { return say(problem: "Passwords do not match.") }
    await working {
      do throws(Auth.Problem) {
        switch try await auth.signUp(email: self.address, password: password, name: self.fullName) {
        case .signedIn(let session): await self.enter(session)
        case .exists:
          self.show(.signIn, problem: "You already have an account with this email. Sign in below.")
        case .checkInbox:
          self.resendAt = .now.addingTimeInterval(Self.resendWait)
          self.show(.inbox)
        }
      } catch { self.say(problem: error.message) }
    }
  }

  func continueWithGoogle(over window: ASPresentationAnchor) async {
    guard let auth, !isAskingGoogle else { return }
    say()
    isAskingGoogle = true
    defer { isAskingGoogle = false }
    do {
      await enter(try await auth.google(from: window))
    } catch let refused as Auth.Problem {
      say(problem: refused.message)
    } catch let closed as ASWebAuthenticationSessionError where closed.code == .canceledLogin {
      // The teacher closed Google's window.
    } catch {
      say(problem: "Google sign-in didn't finish. Try again, or use your email and password below.")
    }
  }

  func sendResetLink() async {
    guard let auth else { return }
    guard !address.isEmpty else {
      return say(problem: "Enter your email address first, then choose Forgot password?")
    }
    await working {
      do throws(Auth.Problem) {
        try await auth.recover(email: self.address)
        self.say(news: "Password reset email sent. Check your inbox.")
      } catch { self.say(problem: error.message) }
    }
  }

  func resend() async {
    guard let auth else { return }
    await working {
      do throws(Auth.Problem) {
        try await auth.resend(email: self.address)
        self.resendAt = .now.addingTimeInterval(Self.resendWait)
        self.say(news: "Sent. Check your inbox again, including the spam folder.")
      } catch {
        // "For security purposes, you can only request this after 43 seconds."
        guard let seconds = error.message.firstMatch(of: /(\d+)\s*second/).flatMap({ TimeInterval($0.1) }) else {
          return self.say(problem: error.message)
        }
        self.resendAt = .now.addingTimeInterval(seconds)
        self.say(problem: "Wait a moment before sending another email.")
      }
    }
  }

  private func enter(_ session: TeacherSession) async {
    if let problem = await desk?.enter(session) { say(problem: problem) }
  }

  private func working(_ step: () async -> Void) async {
    guard !isBusy else { return }
    say()
    isBusy = true
    await step()
    isBusy = false
  }

  private func say(problem: String? = nil, news: String? = nil) { (self.problem, self.news) = (problem, news) }
}
