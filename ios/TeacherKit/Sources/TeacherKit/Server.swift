import Foundation

/// FullVision's server: gradebook-prod in Canada (ca-central-1), and its publishable key, the same one fullvision.ca
/// gives every browser. The key only identifies the app; what a teacher may read and change is decided by their
/// sign-in and the database's own rules.
public enum Server {
  public static let url = URL(string: "https://novsfeqjhbleyyaztmlh.supabase.co")!
  public static let key = "sb_publishable_FfgtpNV7PStzUvYVD7qWOg_aAVjGrTY"
}
