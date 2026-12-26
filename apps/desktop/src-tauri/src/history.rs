//! The global undo/redo history, shared by all monitors.
//!
//! Each overlay keeps its own changes; the core only records which overlay made each change
//! and in what order, so Undo always reverts the most recent edit on whichever monitor it
//! happened. Edits that touch several monitors at once (Clear all) share a group and count
//! as one step.

use std::{collections::VecDeque, sync::Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, EventTarget, Manager, State, WebviewWindow};

/// How many steps can be undone.
pub const HISTORY_LIMIT: usize = 6;

/// Sent to one overlay: apply or revert one of its changes.
pub const HISTORY_APPLY_EVENT: &str = "history-apply";
/// Sent to every window whenever undo/redo availability changes.
pub const HISTORY_STATE_EVENT: &str = "history-state";

#[derive(Clone, Debug, PartialEq, Eq)]
struct Part {
    window: String,
    change_id: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct Entry {
    group: Option<String>,
    parts: Vec<Part>,
}

#[derive(Debug, Default)]
pub struct History {
    undo: VecDeque<Entry>,
    redo: Vec<Entry>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryState {
    pub can_undo: bool,
    pub can_redo: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Undo,
    Redo,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ApplyPayload<'a> {
    change_id: &'a str,
    direction: Direction,
}

impl History {
    /// Records a new change. A change with the same group as the latest entry joins it.
    /// Any new change makes the redo stack obsolete.
    pub fn push(&mut self, window: &str, change_id: &str, group: Option<&str>) {
        self.redo.clear();
        let part = Part {
            window: window.to_owned(),
            change_id: change_id.to_owned(),
        };
        if let (Some(group), Some(last)) = (group, self.undo.back_mut()) {
            if last.group.as_deref() == Some(group) {
                last.parts.push(part);
                return;
            }
        }
        self.undo.push_back(Entry {
            group: group.map(str::to_owned),
            parts: vec![part],
        });
        while self.undo.len() > HISTORY_LIMIT {
            self.undo.pop_front();
        }
    }

    fn undo(&mut self) -> Option<Entry> {
        let entry = self.undo.pop_back()?;
        self.redo.push(entry.clone());
        Some(entry)
    }

    fn redo(&mut self) -> Option<Entry> {
        let entry = self.redo.pop()?;
        self.undo.push_back(entry.clone());
        Some(entry)
    }

    pub fn clear(&mut self) {
        self.undo.clear();
        self.redo.clear();
    }

    pub fn state(&self) -> HistoryState {
        HistoryState {
            can_undo: !self.undo.is_empty(),
            can_redo: !self.redo.is_empty(),
        }
    }
}

#[derive(Default)]
pub struct SharedHistory(Mutex<History>);

/// Records a change made by the calling overlay.
#[tauri::command]
pub fn history_push(
    app: AppHandle,
    window: WebviewWindow,
    history: State<'_, SharedHistory>,
    change_id: String,
    group: Option<String>,
) {
    let state = history.0.lock().ok().map(|mut h| {
        h.push(window.label(), &change_id, group.as_deref());
        h.state()
    });
    if let Some(state) = state {
        broadcast_state(&app, state);
    }
}

#[tauri::command]
pub fn undo(app: AppHandle) {
    step(&app, Direction::Undo);
}

#[tauri::command]
pub fn redo(app: AppHandle) {
    step(&app, Direction::Redo);
}

#[tauri::command]
pub fn get_history_state(history: State<'_, SharedHistory>) -> HistoryState {
    history.0.lock().map(|h| h.state()).unwrap_or(HistoryState {
        can_undo: false,
        can_redo: false,
    })
}

/// Forgets everything, e.g. when all windows (and their ink) are destroyed.
pub fn clear(app: &AppHandle) {
    let Some(history) = app.try_state::<SharedHistory>() else {
        return;
    };
    let state = history.0.lock().ok().map(|mut h| {
        h.clear();
        h.state()
    });
    if let Some(state) = state {
        broadcast_state(app, state);
    }
}

fn step(app: &AppHandle, direction: Direction) {
    let Some(history) = app.try_state::<SharedHistory>() else {
        return;
    };
    let result = history.0.lock().ok().map(|mut h| {
        let entry = match direction {
            Direction::Undo => h.undo(),
            Direction::Redo => h.redo(),
        };
        (entry, h.state())
    });
    let Some((entry, state)) = result else {
        return;
    };
    if let Some(entry) = entry {
        for part in &entry.parts {
            let payload = ApplyPayload {
                change_id: &part.change_id,
                direction,
            };
            let target = EventTarget::webview_window(part.window.clone());
            if let Err(err) = app.emit_to(target, HISTORY_APPLY_EVENT, payload) {
                eprintln!("DigiPen: failed to send {direction:?}: {err}");
            }
        }
    }
    broadcast_state(app, state);
}

fn broadcast_state(app: &AppHandle, state: HistoryState) {
    if let Err(err) = app.emit(HISTORY_STATE_EVENT, state) {
        eprintln!("DigiPen: failed to broadcast history state: {err}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(entry: Option<Entry>) -> Vec<(String, String)> {
        entry
            .map(|e| {
                e.parts
                    .into_iter()
                    .map(|p| (p.window, p.change_id))
                    .collect()
            })
            .unwrap_or_default()
    }

    fn pair(w: &str, c: &str) -> (String, String) {
        (w.to_owned(), c.to_owned())
    }

    #[test]
    fn undoes_and_redoes_across_monitors_in_order() {
        let mut h = History::default();
        h.push("overlay-0", "a", None);
        h.push("overlay-1", "b", None);
        assert_eq!(ids(h.undo()), vec![pair("overlay-1", "b")]);
        assert_eq!(ids(h.undo()), vec![pair("overlay-0", "a")]);
        assert_eq!(ids(h.undo()), vec![]);
        assert_eq!(ids(h.redo()), vec![pair("overlay-0", "a")]);
        assert_eq!(ids(h.redo()), vec![pair("overlay-1", "b")]);
        assert_eq!(ids(h.redo()), vec![]);
    }

    #[test]
    fn keeps_only_the_last_six_steps() {
        let mut h = History::default();
        for i in 0..10 {
            h.push("overlay-0", &i.to_string(), None);
        }
        let mut undone = Vec::new();
        while let Some(entry) = h.undo() {
            undone.push(entry.parts[0].change_id.clone());
        }
        assert_eq!(undone, ["9", "8", "7", "6", "5", "4"]);
        assert_eq!(undone.len(), HISTORY_LIMIT);
    }

    #[test]
    fn a_new_change_clears_redo() {
        let mut h = History::default();
        h.push("overlay-0", "a", None);
        h.undo();
        assert!(h.state().can_redo);
        h.push("overlay-0", "b", None);
        assert_eq!(
            h.state(),
            HistoryState {
                can_undo: true,
                can_redo: false
            }
        );
    }

    #[test]
    fn grouped_changes_count_as_one_step() {
        let mut h = History::default();
        h.push("overlay-0", "x", None);
        h.push("overlay-0", "clear-0", Some("clear-1"));
        h.push("overlay-1", "clear-1", Some("clear-1"));
        assert_eq!(
            ids(h.undo()),
            vec![pair("overlay-0", "clear-0"), pair("overlay-1", "clear-1")]
        );
        assert_eq!(ids(h.undo()), vec![pair("overlay-0", "x")]);
        // A different group starts a new step.
        h.push("overlay-0", "g1", Some("one"));
        h.push("overlay-0", "g2", Some("two"));
        assert_eq!(ids(h.undo()), vec![pair("overlay-0", "g2")]);
    }

    #[test]
    fn grouped_clear_survives_redo_then_branches_as_one_edit() {
        let mut h = History::default();
        h.push("left", "pen", None);
        h.push("left", "a", Some("clear"));
        h.push("right", "b", Some("clear"));
        let group = vec![pair("left", "a"), pair("right", "b")];
        assert_eq!(ids(h.undo()), group);
        assert_eq!(ids(h.redo()), group);
        assert_eq!(ids(h.undo()), group);
        h.push("right", "text", None);
        assert!(h.redo().is_none());
        assert_eq!(ids(h.undo()), vec![pair("right", "text")]);
        assert_eq!(ids(h.undo()), vec![pair("left", "pen")]);
    }

    #[test]
    fn clear_forgets_everything() {
        let mut h = History::default();
        h.push("overlay-0", "a", None);
        h.undo();
        h.push("overlay-0", "b", None);
        h.clear();
        assert_eq!(
            h.state(),
            HistoryState {
                can_undo: false,
                can_redo: false
            }
        );
    }
}
