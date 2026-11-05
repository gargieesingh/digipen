//! Crash reports and usage statistics, sent to Sentry.
//!
//! Only crashes/errors and simple usage counts (such as "pen selected") are sent — never
//! drawings, text, screenshots or keystrokes. Nothing is sent when the user turns it off
//! in the tray, or when the build has no Sentry DSN.

use std::{collections::BTreeMap, sync::Mutex, time::Duration};

use tauri::{AppHandle, Manager};

use crate::settings::SettingsStore;

/// Set at build time (a GitHub Actions secret); without it telemetry is always off.
const SENTRY_DSN: Option<&str> = option_env!("SENTRY_DSN");

static CLIENT: Mutex<Option<sentry::ClientInitGuard>> = Mutex::new(None);
static USAGE: Mutex<BTreeMap<String, u64>> = Mutex::new(BTreeMap::new());

fn dsn() -> Option<&'static str> {
    SENTRY_DSN.map(str::trim).filter(|dsn| !dsn.is_empty())
}

fn enabled() -> bool {
    CLIENT.lock().map(|c| c.is_some()).unwrap_or(false)
}

/// Starts telemetry at launch if the user has it on.
pub fn init(app: &AppHandle) {
    let wanted = app
        .try_state::<SettingsStore>()
        .map(|s| s.get().telemetry)
        .unwrap_or(false);
    if wanted {
        start();
    }
}

fn start() {
    let Some(dsn) = dsn() else { return };
    let Ok(mut client) = CLIENT.lock() else {
        return;
    };
    if client.is_some() {
        return;
    }
    let mut options = sentry::ClientOptions::default();
    options.release = sentry::release_name!();
    // Never attach personal data such as user names or IP-derived identity.
    options.send_default_pii = false;
    *client = Some(sentry::init((dsn, options)));
}

fn stop() {
    if let Ok(mut client) = CLIENT.lock() {
        if let Some(guard) = client.take() {
            guard.close(Some(Duration::from_secs(2)));
        }
    }
}

/// Turns telemetry on or off and saves the choice.
pub fn set_enabled(app: &AppHandle, on: bool) {
    if let Some(store) = app.try_state::<SettingsStore>() {
        store.update(|s| s.telemetry = on);
    }
    if on {
        start();
    } else {
        flush_usage();
        stop();
        if let Ok(mut usage) = USAGE.lock() {
            usage.clear();
        }
    }
}

/// Counts one use of a feature (only while telemetry is on).
pub fn track(name: &str) {
    if !enabled() {
        return;
    }
    if let Ok(mut usage) = USAGE.lock() {
        *usage.entry(name.to_owned()).or_default() += 1;
    }
}

/// Sends the usage counts collected so far as one event.
fn flush_usage() {
    if !enabled() {
        return;
    }
    let counts = USAGE
        .lock()
        .map(|mut usage| std::mem::take(&mut *usage))
        .unwrap_or_default();
    if counts.is_empty() {
        return;
    }
    sentry::with_scope(
        |scope| {
            for (name, count) in &counts {
                scope.set_extra(name, (*count).into());
            }
        },
        || sentry::capture_message("Session usage", sentry::Level::Info),
    );
}

/// Sends pending usage and waits briefly for delivery. Called when DigiPen quits.
pub fn shutdown() {
    flush_usage();
    stop();
}

/// Called by the WebViews for usage counts ("tool:pen"…).
#[tauri::command]
pub fn track_usage(name: String) {
    // Names come from DigiPen's own code; cap the length so nothing large is ever stored.
    track(&name.chars().take(64).collect::<String>());
}

/// Called by the WebViews when a JavaScript error is not handled.
#[tauri::command]
pub fn report_error(message: String) {
    if enabled() {
        let message: String = message.chars().take(2000).collect();
        sentry::capture_message(&message, sentry::Level::Error);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_is_tracked_while_disabled() {
        // No client is started in tests (no DSN), so tracking is a no-op.
        track("tool:pen");
        assert!(USAGE.lock().unwrap().is_empty());
    }
}
