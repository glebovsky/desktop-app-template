use tauri::plugin::{Builder, TauriPlugin};
use tauri::utils::config::FrontendDist;
use tauri::{Config, Manager, Runtime, Url};

/// Label of the webview the lock applies to: the one window the capability in
/// `capabilities/default.json` gives IPC access to.
pub const LOCKED_WEBVIEW_LABEL: &str = "main";

/// Where the app's own pages are served from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppOrigin {
    scheme: String,
    host: String,
    port: Option<u16>,
}

impl AppOrigin {
    /// The origin of `url`, or `None` for a URL without a host (`about:`,
    /// `data:`, `blob:`, `mailto:`), which is never an app page.
    pub fn of(url: &Url) -> Option<Self> {
        Some(Self {
            scheme: url.scheme().to_owned(),
            host: url.host_str()?.to_owned(),
            port: url.port_or_known_default(),
        })
    }

    /// The origin Tauri serves embedded assets from: `tauri://localhost` on
    /// macOS, Linux and iOS, and `http://tauri.localhost` on Windows and
    /// Android (`https://tauri.localhost` when the window sets
    /// `useHttpsScheme`). Mirrors `tauri::protocol::origin`.
    pub fn custom_protocol(served_over_http: bool, use_https_scheme: bool) -> Self {
        if served_over_http {
            Self {
                scheme: if use_https_scheme { "https" } else { "http" }.to_owned(),
                host: "tauri.localhost".to_owned(),
                port: Some(if use_https_scheme { 443 } else { 80 }),
            }
        } else {
            Self {
                scheme: "tauri".to_owned(),
                host: "localhost".to_owned(),
                port: None,
            }
        }
    }

    /// The origin the app is loaded from: `app_url` when Tauri loads the
    /// frontend from a URL (`devUrl` in development, a URL `frontendDist` in
    /// production), and the custom protocol otherwise. `None` means `app_url`
    /// has no host, so no navigation can be allowed.
    pub fn resolve(
        app_url: Option<&Url>,
        served_over_http: bool,
        use_https_scheme: bool,
    ) -> Option<Self> {
        match app_url {
            Some(url) => Self::of(url),
            None => Some(Self::custom_protocol(served_over_http, use_https_scheme)),
        }
    }
}

/// Whether the locked webview may navigate to `url`: only when scheme, host
/// and port all match the app's own origin.
pub fn is_navigation_allowed(url: &Url, app_origin: &AppOrigin) -> bool {
    AppOrigin::of(url).is_some_and(|origin| origin == *app_origin)
}

/// The URL Tauri loads the frontend from, when it is not the custom protocol.
/// Mirrors `AppManager::get_app_url`.
fn app_url(config: &Config, dev: bool) -> Option<&Url> {
    if dev {
        config.build.dev_url.as_ref()
    } else {
        match config.build.frontend_dist.as_ref() {
            Some(FrontendDist::Url(url)) => Some(url),
            _ => None,
        }
    }
}

fn uses_https_scheme(config: &Config, webview_label: &str) -> bool {
    config
        .app
        .windows
        .iter()
        .find(|window| window.label == webview_label)
        .is_some_and(|window| window.use_https_scheme)
}

/// Keeps the main webview on the app's own origin.
///
/// Every navigation the webview starts (a link, `location.href`, a redirect,
/// and on macOS an iframe load too) is cancelled unless it stays on the origin
/// the app is served from. External links go through `desktop_open_external`.
///
/// A plugin hook is used so the `main` window can stay declared in
/// `tauri.conf.json`: the webview builder's `on_navigation` only exists for
/// windows created in Rust.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("navigation-lock")
        .on_navigation(|webview, url| {
            if webview.label() != LOCKED_WEBVIEW_LABEL {
                return true;
            }

            let config = webview.config();
            let app_origin = AppOrigin::resolve(
                app_url(config, tauri::is_dev()),
                cfg!(any(windows, target_os = "android")),
                uses_https_scheme(config, LOCKED_WEBVIEW_LABEL),
            );
            let allowed = app_origin
                .as_ref()
                .is_some_and(|origin| is_navigation_allowed(url, origin));

            if !allowed {
                // Debug only: a page could otherwise fill the release log file
                // by navigating in a loop. Scheme and host are ASCII after
                // parsing, and the path and query are left out on purpose.
                log::debug!(
                    "Blocked navigation of the {LOCKED_WEBVIEW_LABEL} webview to {}://{}",
                    url.scheme(),
                    url.host_str().unwrap_or_default()
                );
            }

            allowed
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(value: &str) -> Url {
        Url::parse(value).expect("test URL must parse")
    }

    fn dev_origin() -> AppOrigin {
        AppOrigin::resolve(Some(&url("http://localhost:1420")), false, false)
            .expect("the dev URL has a host")
    }

    fn macos_origin() -> AppOrigin {
        AppOrigin::custom_protocol(false, false)
    }

    fn windows_origin() -> AppOrigin {
        AppOrigin::custom_protocol(true, false)
    }

    #[test]
    fn allows_the_dev_server_origin_in_development() {
        let origin = dev_origin();

        for allowed in [
            "http://localhost:1420",
            "http://localhost:1420/",
            "http://localhost:1420/settings?tab=about#top",
        ] {
            assert!(is_navigation_allowed(&url(allowed), &origin), "{allowed}");
        }
    }

    #[test]
    fn blocks_other_origins_in_development() {
        let origin = dev_origin();

        for blocked in [
            "https://example.com",
            "http://localhost",
            "http://localhost:3000",
            "https://localhost:1420",
            "http://127.0.0.1:1420",
            "http://localhost.example.com:1420",
            "http://localhost:1420@example.com",
            "tauri://localhost",
        ] {
            assert!(!is_navigation_allowed(&url(blocked), &origin), "{blocked}");
        }
    }

    #[test]
    fn allows_the_custom_protocol_origin_on_macos_and_linux() {
        let origin = macos_origin();

        assert!(is_navigation_allowed(&url("tauri://localhost"), &origin));
        assert!(is_navigation_allowed(
            &url("tauri://localhost/design-system/components"),
            &origin
        ));
    }

    #[test]
    fn blocks_other_origins_on_macos_and_linux() {
        let origin = macos_origin();

        for blocked in [
            "https://example.com",
            "http://tauri.localhost",
            "https://tauri.localhost",
            "http://localhost:1420",
            "tauri://example.com",
            "tauri://localhost.example.com",
            "tauri://localhost:8080",
            "ipc://localhost",
        ] {
            assert!(!is_navigation_allowed(&url(blocked), &origin), "{blocked}");
        }
    }

    #[test]
    fn allows_the_http_custom_protocol_origin_on_windows() {
        let origin = windows_origin();

        assert!(is_navigation_allowed(
            &url("http://tauri.localhost"),
            &origin
        ));
        assert!(is_navigation_allowed(
            &url("http://tauri.localhost/settings"),
            &origin
        ));
        assert!(!is_navigation_allowed(
            &url("https://tauri.localhost"),
            &origin
        ));
        assert!(!is_navigation_allowed(&url("tauri://localhost"), &origin));
        assert!(!is_navigation_allowed(
            &url("http://tauri.localhost:8080"),
            &origin
        ));
        assert!(!is_navigation_allowed(
            &url("http://evil.tauri.localhost"),
            &origin
        ));
    }

    #[test]
    fn follows_use_https_scheme_on_windows() {
        let origin = AppOrigin::custom_protocol(true, true);

        assert!(is_navigation_allowed(
            &url("https://tauri.localhost/settings"),
            &origin
        ));
        assert!(!is_navigation_allowed(
            &url("http://tauri.localhost"),
            &origin
        ));
    }

    #[test]
    fn blocks_urls_without_a_host() {
        for origin in [dev_origin(), macos_origin(), windows_origin()] {
            for blocked in [
                "about:blank",
                "data:text/html,<h1>hi</h1>",
                "javascript:alert(1)",
                "mailto:hello@example.com",
                "blob:tauri://localhost/2f1c",
                "file:///etc/passwd",
            ] {
                assert!(!is_navigation_allowed(&url(blocked), &origin), "{blocked}");
            }
        }
    }

    #[test]
    fn a_url_frontend_replaces_the_custom_protocol_origin() {
        let origin = AppOrigin::resolve(Some(&url("https://app.example.com/base/")), false, false)
            .expect("the frontend URL has a host");

        assert!(is_navigation_allowed(
            &url("https://app.example.com/base/settings"),
            &origin
        ));
        assert!(is_navigation_allowed(
            &url("https://app.example.com:443/"),
            &origin
        ));
        assert!(!is_navigation_allowed(&url("tauri://localhost"), &origin));
        assert!(!is_navigation_allowed(&url("https://example.com"), &origin));
    }

    #[test]
    fn an_app_url_without_a_host_allows_nothing() {
        assert_eq!(
            AppOrigin::resolve(Some(&url("about:blank")), false, false),
            None
        );
    }

    #[test]
    fn reads_the_app_url_and_https_scheme_from_the_config() {
        let config: Config = serde_json::from_value(serde_json::json!({
            "identifier": "com.example.test",
            "build": {
                "devUrl": "http://localhost:1420",
                "frontendDist": "../dist"
            },
            "app": {
                "windows": [
                    { "label": "main", "useHttpsScheme": true },
                    { "label": "other" }
                ]
            }
        }))
        .expect("the test config must deserialize");

        assert_eq!(
            app_url(&config, true).map(Url::as_str),
            Some("http://localhost:1420/")
        );
        assert_eq!(app_url(&config, false), None);
        assert!(uses_https_scheme(&config, "main"));
        assert!(!uses_https_scheme(&config, "other"));
        assert!(!uses_https_scheme(&config, "missing"));
    }

    #[test]
    fn the_template_config_resolves_to_the_expected_origins() {
        let config: Config = serde_json::from_str(include_str!("../tauri.conf.json"))
            .expect("tauri.conf.json must deserialize");

        assert_eq!(
            AppOrigin::resolve(app_url(&config, true), false, false),
            Some(dev_origin())
        );
        assert_eq!(
            AppOrigin::resolve(
                app_url(&config, false),
                false,
                uses_https_scheme(&config, LOCKED_WEBVIEW_LABEL)
            ),
            Some(macos_origin())
        );
        assert_eq!(
            AppOrigin::resolve(
                app_url(&config, false),
                true,
                uses_https_scheme(&config, LOCKED_WEBVIEW_LABEL)
            ),
            Some(windows_origin())
        );
    }
}
