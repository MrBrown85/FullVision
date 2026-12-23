import TeacherReports

/// The large screens' error reports, to a Sentry project of their own.
public enum DeskReports {
  /// That project's address. While it is empty, reports are off.
  static let dsn = ""

  public static func start() { CrashReports.start(dsn: dsn, environment: "teacher-mac") }
}
