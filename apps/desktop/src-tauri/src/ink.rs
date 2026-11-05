//! Actions on the ink of every monitor at once.

use std::sync::atomic::{AtomicU64, Ordering};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

/// Sent to every overlay: remove all ink, recording it under the given history group.
pub const CLEAR_ALL_EVENT: &str = "clear-all";

static NEXT_GROUP: AtomicU64 = AtomicU64::new(1);

#[derive(Clone, Debug, Serialize)]
struct ClearAll {
    /// Shared by every overlay's change so one Undo restores all monitors.
    group: String,
}

/// Clears the ink on every monitor as one undoable step.
pub fn clear_all(app: &AppHandle) {
    let group = format!("clear-{}", NEXT_GROUP.fetch_add(1, Ordering::Relaxed));
    if let Err(err) = app.emit(CLEAR_ALL_EVENT, ClearAll { group }) {
        eprintln!("DigiPen: failed to clear the ink: {err}");
    }
}

#[tauri::command]
pub fn clear_all_ink(app: AppHandle) {
    clear_all(&app);
}
