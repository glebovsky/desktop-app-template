pub mod desktop_close_guard;
pub mod desktop_file_service;
pub mod desktop_log;
pub mod desktop_open_external;
pub mod desktop_updater;
pub mod macos_lifecycle;
pub mod menu;
pub mod navigation_lock;
pub mod rate_limiter;
pub mod safe_file_store;

use desktop_close_guard::{
    desktop_confirm_close, desktop_set_close_guard, DesktopCloseGuardState,
};
use desktop_file_service::{
    desktop_open_file, desktop_read_file, desktop_release_file, desktop_save_as_file,
    desktop_save_file, DesktopFileState,
};
use desktop_log::{desktop_log, DesktopLogState};
use desktop_open_external::{desktop_open_external, DesktopOpenExternalState};
use desktop_updater::{
    desktop_check_for_update, desktop_install_update, desktop_updater_status, DesktopUpdaterState,
};
use tauri::Manager;
use tauri_plugin_window_state::StateFlags;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let log_level = if cfg!(debug_assertions) {
        log::LevelFilter::Debug
    } else {
        log::LevelFilter::Info
    };

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::new().level(log_level).build());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }));

    builder
        // Exclude VISIBLE so the window stays hidden until React finishes first
        // paint and calls `revealWindow()` (anti-flash startup).
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::all() - StateFlags::VISIBLE)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        // Keeps the main webview on the app's own origin. External links leave
        // through `desktop_open_external`, which calls the Rust `open_url`
        // function of `tauri-plugin-opener`. That plugin is deliberately not
        // registered here, so the webview gets neither its commands nor its
        // link-click script.
        .plugin(navigation_lock::init())
        .manage(DesktopCloseGuardState::default())
        .manage(DesktopFileState::default())
        .manage(DesktopLogState::default())
        .manage(DesktopOpenExternalState::default())
        .setup(|app| {
            let updater_configured =
                desktop_updater::is_updater_configured(app.config().plugins.0.get("updater"));
            #[cfg(desktop)]
            if updater_configured {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            app.manage(DesktopUpdaterState::new(updater_configured));

            #[cfg(target_os = "macos")]
            {
                let _ = menu::install(app, updater_configured);
                let _ = macos_lifecycle::install(app);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                desktop_close_guard::handle_window_close_requested(window, api);
            }
        })
        .on_menu_event(menu::handle_menu_event)
        .invoke_handler(tauri::generate_handler![
            desktop_open_file,
            desktop_read_file,
            desktop_save_file,
            desktop_save_as_file,
            desktop_release_file,
            desktop_updater_status,
            desktop_check_for_update,
            desktop_install_update,
            desktop_log,
            desktop_open_external,
            desktop_set_close_guard,
            desktop_confirm_close,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| match event {
            tauri::RunEvent::ExitRequested { code, api, .. } => {
                desktop_close_guard::handle_exit_requested(app, code, &api);
            }
            tauri::RunEvent::Exit => {
                // Drops after the last written entry are otherwise lost at exit.
                app.state::<DesktopLogState>().flush_dropped();
            }
            _ => {}
        });
}
