fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "desktop_open_file",
                "desktop_read_file",
                "desktop_save_file",
                "desktop_save_as_file",
                "desktop_release_file",
                "desktop_updater_status",
                "desktop_check_for_update",
                "desktop_install_update",
                "desktop_log",
                "desktop_open_external",
                "desktop_set_close_guard",
                "desktop_confirm_close",
            ]),
        ),
    )
    .expect("failed to build Tauri application manifest");
}
