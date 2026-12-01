use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{App, AppHandle, Emitter, Runtime};

pub const OPEN_SETTINGS_MENU_ID: &str = "app-open-settings";
pub const OPEN_SETTINGS_EVENT: &str = "app://open-settings";

pub fn install<R: Runtime>(app: &App<R>) -> tauri::Result<()> {
    let app_name = app.package_info().name.clone();

    let settings_item = MenuItem::with_id(
        app,
        OPEN_SETTINGS_MENU_ID,
        "Settings...",
        true,
        Some("CmdOrCtrl+,"),
    )?;

    let app_submenu = Submenu::with_items(
        app,
        app_name,
        true,
        &[
            &PredefinedMenuItem::about(app, None, None)?,
            &PredefinedMenuItem::separator(app)?,
            &settings_item,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::services(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;

    let file_submenu =
        Submenu::with_items(app, "File", true, &[&PredefinedMenuItem::close_window(app, None)?])?;

    let edit_submenu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let view_submenu =
        Submenu::with_items(app, "View", true, &[&PredefinedMenuItem::fullscreen(app, None)?])?;

    let window_submenu = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;

    let menu = Menu::with_items(
        app,
        &[
            &app_submenu,
            &file_submenu,
            &edit_submenu,
            &view_submenu,
            &window_submenu,
        ],
    )?;

    app.set_menu(menu)?;
    Ok(())
}

pub fn handle_menu_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    if should_emit_open_settings(event.id().as_ref()) {
        let _ = app.emit_to("main", OPEN_SETTINGS_EVENT, ());
    }
}

fn should_emit_open_settings(menu_id: &str) -> bool {
    menu_id == OPEN_SETTINGS_MENU_ID
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_menu_id_triggers_open_settings_event() {
        assert!(should_emit_open_settings(OPEN_SETTINGS_MENU_ID));
        assert!(!should_emit_open_settings("other-menu-item"));
    }

    #[test]
    fn open_settings_event_uses_app_scheme() {
        assert_eq!(OPEN_SETTINGS_EVENT, "app://open-settings");
    }
}
