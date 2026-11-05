//! Starting DigiPen when Windows starts.

use tauri::{AppHandle, Manager};
use tauri_plugin_autostart::ManagerExt;

use crate::settings::SettingsStore;

/// Makes the system's autostart entry match the saved setting.
pub fn apply(app: &AppHandle, enabled: bool) {
    let launcher = app.autolaunch();
    let result = match (enabled, launcher.is_enabled()) {
        (true, Ok(false)) => launcher.enable(),
        (false, Ok(true)) => launcher.disable(),
        (_, Ok(_)) => Ok(()),
        (_, Err(err)) => Err(err),
    };
    if let Err(err) = result {
        eprintln!("DigiPen: failed to update start-with-Windows: {err}");
    }
}

/// Applies the saved setting at launch (on by default, so a fresh install autostarts).
pub fn apply_saved(app: &AppHandle) {
    if let Some(store) = app.try_state::<SettingsStore>() {
        apply(app, store.get().autostart);
    }
}

/// Changes and saves the setting, then applies it.
pub fn set(app: &AppHandle, enabled: bool) {
    if let Some(store) = app.try_state::<SettingsStore>() {
        store.update(|s| s.autostart = enabled);
    }
    apply(app, enabled);
}
