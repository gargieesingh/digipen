//! Signed updates for the native tray host. No network work on the UI thread.
use std::{
    process::Command,
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::Duration,
};

use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_updater::UpdaterExt;

use crate::{mode_runtime, tray};

const KEY: Option<&str> = option_env!("DIGIPEN_UPDATE_PUBLIC_KEY");
const RELEASES: &str = "https://github.com/gargieesingh/digipen/releases";
const FEED: &str = "https://github.com/gargieesingh/digipen/releases/latest/download/latest.json";
static BUSY: AtomicBool = AtomicBool::new(false);

fn configured() -> Option<&'static str> {
    KEY.map(str::trim).filter(|key| !key.is_empty())
}

pub fn schedule(app: &AppHandle) {
    if cfg!(debug_assertions) || configured().is_none() {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(30));
        loop {
            if mode_runtime::get_mode() == "draw" {
                thread::sleep(Duration::from_secs(600));
                continue;
            }
            check(&app, false);
            thread::sleep(Duration::from_secs(24 * 60 * 60));
        }
    });
}

fn confirm(app: &AppHandle, text: &str) -> bool {
    app.dialog()
        .message(text)
        .title("Update DigiPen")
        .buttons(MessageDialogButtons::YesNo)
        .blocking_show()
}

fn fallback(app: &AppHandle) {
    if !confirm(
        app,
        "Automatic update unavailable. Open official DigiPen releases in your browser?",
    ) {
        return;
    }
    #[cfg(windows)]
    let browser = "explorer.exe";
    #[cfg(not(windows))]
    let browser = "xdg-open";
    if Command::new(browser).arg(RELEASES).status().is_err() {
        app.dialog().message(RELEASES).blocking_show();
    }
}

pub fn check(app: &AppHandle, manual: bool) {
    if BUSY.swap(true, Ordering::AcqRel) {
        if manual {
            app.dialog()
                .message("An update check is already in progress.")
                .show(|_| {});
        }
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        tray::update_label(&app, "Checking for updates…");
        let result = run(&app, manual);
        let label = if matches!(result, Ok(true)) {
            "Update DigiPen (available)"
        } else {
            "Update DigiPen"
        };
        tray::update_label(&app, label);
        if result.is_err() && manual {
            fallback(&app);
        }
        BUSY.store(false, Ordering::Release);
    });
}

/// Returns true when an available update was deferred.
fn run(app: &AppHandle, manual: bool) -> Result<bool, Box<dyn std::error::Error>> {
    let key = configured().ok_or("unsigned build")?;
    let updater = app
        .updater_builder()
        .pubkey(key)
        .endpoints(vec![FEED.parse()?])?
        .timeout(Duration::from_secs(90))
        .build()?;
    let Some(update) = tauri::async_runtime::block_on(updater.check())? else {
        if manual {
            app.dialog()
                .message("DigiPen is up to date.")
                .blocking_show();
        }
        return Ok(false);
    };
    if !trusted(&update.download_url) {
        return Err("unexpected update source".into());
    }
    tray::update_label(app, "Downloading DigiPen…");
    let bytes = tauri::async_runtime::block_on(update.download(|_, _| {}, || {}))?;
    // Avoid interrupting a lesson. The tray can initiate another check at any time.
    if !manual && mode_runtime::get_mode() == "draw" {
        return Ok(true);
    }
    let question = format!(
        "Install DigiPen {} and restart now? Current annotations will be lost. Choose No to update later from the tray.",
        update.version
    );
    if !confirm(app, &question) {
        return Ok(true);
    }
    if let Err(error) = update.install(bytes) {
        app.dialog()
            .message("Installation failed. Use Update DigiPen to retry.")
            .blocking_show();
        return Err(error.into());
    }
    #[cfg(target_os = "linux")]
    app.restart();
    #[cfg(not(target_os = "linux"))]
    Ok(false)
}

fn trusted(url: &tauri::Url) -> bool {
    url.scheme() == "https"
        && url.host_str() == Some("github.com")
        && url.port().is_none()
        && url
            .path()
            .starts_with("/gargieesingh/digipen/releases/download/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unsigned_build_can_initialize_the_updater() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let updater = config["plugins"]["updater"].clone();
        assert!(serde_json::from_value::<tauri_plugin_updater::Config>(updater).is_ok());
    }

    #[test]
    fn restrict_installer_sources() {
        let valid = "https://github.com/gargieesingh/digipen/releases/download/v2/app.exe";
        assert!(trusted(&valid.parse().unwrap()));
        for other in [
            "http://github.com",
            "https://github.com.example.org",
            "https://github.com:4431",
        ] {
            assert!(!trusted(
                &valid.replace("https://github.com", other).parse().unwrap()
            ));
        }
        assert!(!trusted(
            &valid.replace("digipen", "other").parse().unwrap()
        ));
    }
}
