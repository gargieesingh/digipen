//! The shared tool state (tool, color, widths…).
//!
//! Its shape is defined by the frontend (`ToolState` in the ink engine); the core only stores
//! the latest copy and broadcasts every change to all windows. A few keys are also written
//! by the core itself (for example from the tray menu).

use std::sync::Mutex;

use serde_json::{Map, Value};
use tauri::{AppHandle, Emitter, Manager, State};

/// Event sent to every WebView with the full tool state after any change.
pub const TOOL_STATE_EVENT: &str = "tool-state";

#[derive(Default)]
pub struct SharedToolState(Mutex<Map<String, Value>>);

impl SharedToolState {
    /// Starts with the given keys (e.g. saved pressure and smoothing settings).
    pub fn with(initial: Map<String, Value>) -> Self {
        Self(Mutex::new(initial))
    }
}

/// Merges `patch` into `state`. Nested objects (such as per-tool widths) are merged one
/// level deep so a patch can change a single width.
pub fn merge(state: &mut Map<String, Value>, patch: Map<String, Value>) {
    for (key, value) in patch {
        match (state.get_mut(&key), value) {
            (Some(Value::Object(existing)), Value::Object(update)) => {
                for (k, v) in update {
                    existing.insert(k, v);
                }
            }
            (_, value) => {
                state.insert(key, value);
            }
        }
    }
}

/// Returns the current tool state. Empty until the first window has sent its defaults.
#[tauri::command]
pub fn get_tool_state(state: State<'_, SharedToolState>) -> Map<String, Value> {
    state.0.lock().map(|s| s.clone()).unwrap_or_default()
}

/// Applies a partial update and broadcasts the result to every window.
#[tauri::command]
pub fn update_tool_state(app: AppHandle, patch: Map<String, Value>) {
    update(&app, patch);
}

/// Applies a partial update from the core and broadcasts the result.
pub fn update(app: &AppHandle, patch: Map<String, Value>) {
    let Some(shared) = app.try_state::<SharedToolState>() else {
        return;
    };
    let snapshot = match shared.0.lock() {
        Ok(mut state) => {
            merge(&mut state, patch);
            state.clone()
        }
        Err(_) => return,
    };
    crate::settings::on_tool_state(app, &snapshot);
    crate::tray::on_tool_state(app, &snapshot);
    if let Err(err) = app.emit(TOOL_STATE_EVENT, snapshot) {
        eprintln!("DigiPen: failed to broadcast tool state: {err}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn map(value: Value) -> Map<String, Value> {
        value.as_object().cloned().unwrap()
    }

    #[test]
    fn merges_top_level_and_nested_keys() {
        let mut state = map(json!({
            "tool": "pen",
            "color": "#EF4444",
            "widths": { "pen": 4, "highlighter": 20 }
        }));
        merge(
            &mut state,
            map(json!({ "color": "#000000", "widths": { "pen": 8 } })),
        );
        assert_eq!(
            Value::Object(state),
            json!({
                "tool": "pen",
                "color": "#000000",
                "widths": { "pen": 8, "highlighter": 20 }
            })
        );
    }

    #[test]
    fn replaces_non_object_values_with_objects() {
        let mut state = map(json!({ "widths": 3 }));
        merge(&mut state, map(json!({ "widths": { "pen": 2 } })));
        assert_eq!(Value::Object(state), json!({ "widths": { "pen": 2 } }));
    }
}
