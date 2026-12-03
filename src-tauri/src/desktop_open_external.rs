use serde::Serialize;
use tauri::Url;

/// URL schemes the webview may hand to the system default handler. The
/// TypeScript check in `src/app/services/external-url.ts` allows the same two.
pub const ALLOWED_EXTERNAL_SCHEMES: [&str; 2] = ["https", "mailto"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum OpenExternalErrorCode {
    InvalidUrl,
    SchemeNotAllowed,
    OpenFailed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenExternalError {
    pub code: OpenExternalErrorCode,
    pub message: String,
}

impl OpenExternalError {
    fn invalid_url() -> Self {
        Self {
            code: OpenExternalErrorCode::InvalidUrl,
            message: "The URL could not be parsed".to_owned(),
        }
    }

    fn scheme_not_allowed() -> Self {
        Self {
            code: OpenExternalErrorCode::SchemeNotAllowed,
            message: "Only https: and mailto: URLs can be opened".to_owned(),
        }
    }

    fn open_failed(message: impl Into<String>) -> Self {
        Self {
            code: OpenExternalErrorCode::OpenFailed,
            message: message.into(),
        }
    }
}

/// Parses a URL sent by the webview and returns it only when its scheme is in
/// [`ALLOWED_EXTERNAL_SCHEMES`].
///
/// The webview is not trusted, so this repeats the check the TypeScript adapter
/// already made. The caller opens the returned, normalized URL and never the
/// raw input, so the system handler receives exactly the string validated here.
pub fn validate_external_url(url: &str) -> Result<Url, OpenExternalError> {
    let parsed = Url::parse(url).map_err(|_| OpenExternalError::invalid_url())?;

    if ALLOWED_EXTERNAL_SCHEMES.contains(&parsed.scheme()) {
        Ok(parsed)
    } else {
        Err(OpenExternalError::scheme_not_allowed())
    }
}

/// Opens an `https:` or `mailto:` URL in the system default handler.
///
/// A rejected URL is reported to the caller and not logged here: the webview
/// could otherwise fill the log file by calling this command in a loop, past
/// the rate limit `desktop_log` applies. The TypeScript adapter records the
/// rejection through the rate-limited `LogService`.
#[tauri::command]
pub(crate) async fn desktop_open_external(url: String) -> Result<(), OpenExternalError> {
    let target = validate_external_url(&url)?;

    tauri_plugin_opener::open_url(target.as_str(), None::<&str>)
        .map_err(|error| OpenExternalError::open_failed(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rejection(url: &str) -> OpenExternalErrorCode {
        validate_external_url(url)
            .expect_err("the URL must be rejected")
            .code
    }

    #[test]
    fn allows_https_urls() {
        let url = validate_external_url("https://example.com/docs?page=2#intro")
            .expect("https must be allowed");

        assert_eq!(url.as_str(), "https://example.com/docs?page=2#intro");
    }

    #[test]
    fn allows_mailto_urls() {
        let url = validate_external_url("mailto:hello@example.com?subject=Hi")
            .expect("mailto must be allowed");

        assert_eq!(url.as_str(), "mailto:hello@example.com?subject=Hi");
    }

    #[test]
    fn returns_the_normalized_url() {
        let url = validate_external_url("  HTTPS://Example.COM  ").expect("https must be allowed");

        assert_eq!(url.as_str(), "https://example.com/");
    }

    #[test]
    fn rejects_every_other_scheme() {
        for url in [
            "http://example.com",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "tel:+15555550100",
            "ftp://example.com/file",
            "myapp://open",
            "tauri://localhost",
            "about:blank",
            "blob:https://example.com/7f8a1b",
        ] {
            assert_eq!(
                rejection(url),
                OpenExternalErrorCode::SchemeNotAllowed,
                "{url}"
            );
        }
    }

    #[test]
    fn rejects_malformed_urls() {
        for url in [
            "",
            "   ",
            "example.com",
            "/relative/path",
            "https://",
            "https://exa mple.com",
            "://example.com",
        ] {
            assert_eq!(rejection(url), OpenExternalErrorCode::InvalidUrl, "{url:?}");
        }
    }

    #[test]
    fn does_not_treat_a_scheme_inside_the_url_as_the_scheme() {
        assert_eq!(
            rejection("javascript:https://example.com"),
            OpenExternalErrorCode::SchemeNotAllowed
        );
        assert_eq!(
            rejection("http://example.com/?next=https://example.com"),
            OpenExternalErrorCode::SchemeNotAllowed
        );
    }

    #[test]
    fn serializes_errors_with_a_camel_case_code() {
        let error = validate_external_url("http://example.com").expect_err("http is rejected");

        assert_eq!(
            serde_json::to_value(&error).expect("the error serializes"),
            serde_json::json!({
                "code": "schemeNotAllowed",
                "message": "Only https: and mailto: URLs can be opened",
            })
        );
    }
}
