use serde::Deserialize;

/// Log target of every entry forwarded from the webview.
pub const WEBVIEW_LOG_TARGET: &str = "webview";

/// Longest message written to the log, in bytes, including the truncation marker.
pub const MAX_LOG_MESSAGE_BYTES: usize = 8 * 1024;

const TRUNCATION_MARKER: &str = "... [truncated]";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DesktopLogLevel {
    Debug,
    Info,
    Warn,
    Error,
}

impl From<DesktopLogLevel> for log::Level {
    fn from(level: DesktopLogLevel) -> Self {
        match level {
            DesktopLogLevel::Debug => log::Level::Debug,
            DesktopLogLevel::Info => log::Level::Info,
            DesktopLogLevel::Warn => log::Level::Warn,
            DesktopLogLevel::Error => log::Level::Error,
        }
    }
}

/// Makes a webview message safe to write as one log line.
///
/// The message is cut to at most [`MAX_LOG_MESSAGE_BYTES`] bytes on a character
/// boundary (a cut message ends with a truncation marker). Line breaks and tabs
/// become a single space so one entry cannot forge further log lines, and every
/// other control character is removed.
pub fn sanitize_log_message(message: &str) -> String {
    let truncated = message.len() > MAX_LOG_MESSAGE_BYTES;
    let mut end = if truncated {
        MAX_LOG_MESSAGE_BYTES - TRUNCATION_MARKER.len()
    } else {
        message.len()
    };
    while !message.is_char_boundary(end) {
        end -= 1;
    }

    let mut sanitized = String::with_capacity(end + TRUNCATION_MARKER.len());
    for character in message[..end].chars() {
        match character {
            '\n' | '\r' | '\t' | '\u{2028}' | '\u{2029}' => {
                if !sanitized.ends_with(' ') {
                    sanitized.push(' ');
                }
            }
            character if character.is_control() => {}
            character => sanitized.push(character),
        }
    }

    if truncated {
        sanitized.push_str(TRUNCATION_MARKER);
    }

    sanitized
}

fn write_webview_log(level: DesktopLogLevel, message: &str) {
    log::log!(
        target: WEBVIEW_LOG_TARGET,
        level.into(),
        "{}",
        sanitize_log_message(message)
    );
}

/// Writes one webview log entry to the `tauri-plugin-log` outputs.
#[tauri::command]
pub(crate) fn desktop_log(level: DesktopLogLevel, message: String) {
    write_webview_log(level, &message);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    #[test]
    fn keeps_plain_messages_unchanged() {
        assert_eq!(
            sanitize_log_message("Render failed: кнопка 🚀"),
            "Render failed: кнопка 🚀"
        );
        assert_eq!(sanitize_log_message(""), "");
    }

    #[test]
    fn replaces_line_breaks_and_tabs_with_one_space() {
        assert_eq!(
            sanitize_log_message("first\r\nsecond\n\n\tthird\u{2028}fourth\u{2029}fifth"),
            "first second third fourth fifth"
        );
    }

    #[test]
    fn removes_other_control_characters() {
        assert_eq!(
            sanitize_log_message("a\u{0}b\u{1b}[31mc\u{7f}d\u{85}e\u{9b}f"),
            "ab[31mcdef"
        );
    }

    #[test]
    fn cannot_forge_a_second_log_line() {
        let sanitized = sanitize_log_message("boom\n[2026-01-01][ERROR][app] forged entry");

        assert!(!sanitized.contains('\n'));
        assert_eq!(sanitized, "boom [2026-01-01][ERROR][app] forged entry");
    }

    #[test]
    fn keeps_a_message_of_exactly_the_limit() {
        let message = "x".repeat(MAX_LOG_MESSAGE_BYTES);

        assert_eq!(sanitize_log_message(&message), message);
    }

    #[test]
    fn truncates_long_messages_to_the_byte_limit() {
        let sanitized = sanitize_log_message(&"x".repeat(MAX_LOG_MESSAGE_BYTES + 1));

        assert_eq!(sanitized.len(), MAX_LOG_MESSAGE_BYTES);
        assert!(sanitized.ends_with(TRUNCATION_MARKER));
        assert!(sanitized.starts_with("xxxx"));
    }

    #[test]
    fn truncates_on_a_character_boundary() {
        // Each "é" is two bytes, so an odd byte budget lands inside a character.
        let sanitized = sanitize_log_message(&"é".repeat(MAX_LOG_MESSAGE_BYTES));

        assert!(sanitized.len() <= MAX_LOG_MESSAGE_BYTES);
        assert!(sanitized.len() >= MAX_LOG_MESSAGE_BYTES - 1);
        assert!(sanitized.ends_with(TRUNCATION_MARKER));
        assert!(sanitized
            .trim_end_matches(TRUNCATION_MARKER)
            .chars()
            .all(|character| character == 'é'));
    }

    #[test]
    fn truncates_before_stripping_so_huge_input_stays_bounded() {
        let sanitized = sanitize_log_message(&"\n".repeat(10 * MAX_LOG_MESSAGE_BYTES));

        assert_eq!(sanitized, format!(" {TRUNCATION_MARKER}"));
    }

    #[test]
    fn deserializes_only_the_four_known_levels() {
        for (raw, level) in [
            ("\"debug\"", DesktopLogLevel::Debug),
            ("\"info\"", DesktopLogLevel::Info),
            ("\"warn\"", DesktopLogLevel::Warn),
            ("\"error\"", DesktopLogLevel::Error),
        ] {
            assert_eq!(serde_json::from_str::<DesktopLogLevel>(raw).unwrap(), level);
        }

        assert!(serde_json::from_str::<DesktopLogLevel>("\"trace\"").is_err());
        assert!(serde_json::from_str::<DesktopLogLevel>("\"ERROR\"").is_err());
    }

    struct CapturingLogger {
        records: Mutex<Vec<(log::Level, String, String)>>,
    }

    impl log::Log for CapturingLogger {
        fn enabled(&self, _metadata: &log::Metadata) -> bool {
            true
        }

        fn log(&self, record: &log::Record) {
            self.records.lock().unwrap().push((
                record.level(),
                record.target().to_string(),
                record.args().to_string(),
            ));
        }

        fn flush(&self) {}
    }

    static LOGGER: CapturingLogger = CapturingLogger {
        records: Mutex::new(Vec::new()),
    };

    #[test]
    fn writes_sanitized_entries_to_the_webview_target() {
        // No other test installs a logger, so this one owns the process-wide slot.
        log::set_logger(&LOGGER).expect("no logger should be installed yet");
        log::set_max_level(log::LevelFilter::Trace);

        write_webview_log(DesktopLogLevel::Error, "render crashed\nat App");
        write_webview_log(DesktopLogLevel::Debug, "route changed");

        let records = LOGGER.records.lock().unwrap();
        let webview_records: Vec<_> = records
            .iter()
            .filter(|(_, target, _)| target == WEBVIEW_LOG_TARGET)
            .collect();

        assert_eq!(
            webview_records,
            vec![
                &(
                    log::Level::Error,
                    WEBVIEW_LOG_TARGET.to_string(),
                    "render crashed at App".to_string()
                ),
                &(
                    log::Level::Debug,
                    WEBVIEW_LOG_TARGET.to_string(),
                    "route changed".to_string()
                ),
            ]
        );
    }
}
