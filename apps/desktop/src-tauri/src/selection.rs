//! Tracks which overlays currently have a selection, so the toolbar can show its delete
//! button and the Delete key can be captured only when it means "delete the selection".

use std::{collections::HashSet, sync::Mutex};

use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

use crate::input;

/// Sent to every window: whether anything is selected on any monitor.
pub const SELECTION_CHANGED_EVENT: &str = "selection-changed";
/// Sent to every overlay: delete your selection.
pub const DELETE_SELECTION_EVENT: &str = "delete-selection";

#[derive(Default)]
pub struct SharedSelection(Mutex<HashSet<String>>);

/// Called by an overlay whenever its selection becomes empty or non-empty.
#[tauri::command]
pub fn set_selection_active(
    app: AppHandle,
    window: WebviewWindow,
    selection: State<'_, SharedSelection>,
    active: bool,
) {
    let any = selection.0.lock().ok().map(|mut windows| {
        if active {
            windows.insert(window.label().to_owned());
        } else {
            windows.remove(window.label());
        }
        !windows.is_empty()
    });
    if let Some(any) = any {
        publish(&app, any);
    }
}

/// Called by the toolbar's delete button.
#[tauri::command]
pub fn delete_selection(app: AppHandle) {
    request_delete(&app);
}

/// Asks every overlay to delete its selection.
pub fn request_delete(app: &AppHandle) {
    if let Err(err) = app.emit(DELETE_SELECTION_EVENT, ()) {
        eprintln!("DigiPen: failed to request deletion: {err}");
    }
}

/// Forgets all selections (the windows were closed).
pub fn clear(app: &AppHandle) {
    if let Some(selection) = app.try_state::<SharedSelection>() {
        if let Ok(mut windows) = selection.0.lock() {
            windows.clear();
        }
    }
    publish(app, false);
}

fn publish(app: &AppHandle, any: bool) {
    input::set_selection_active(any);
    if let Err(err) = app.emit(SELECTION_CHANGED_EVENT, any) {
        eprintln!("DigiPen: failed to broadcast selection state: {err}");
    }
}
