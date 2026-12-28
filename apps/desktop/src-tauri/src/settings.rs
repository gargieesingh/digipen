//! DigiPen's settings, saved as JSON in the app's config folder.
//!
//! Only settings are stored here; drawings are never saved.

use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Manager};

const FILE_NAME: &str = "settings.json";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Smoothing {
    Off,
    Low,
    Medium,
    High,
}

impl Smoothing {
    pub const ALL: [Smoothing; 4] = [
        Smoothing::Off,
        Smoothing::Low,
        Smoothing::Medium,
        Smoothing::High,
    ];

    /// The value used in the shared tool state ("off", "low"…).
    pub fn as_str(self) -> &'static str {
        match self {
            Smoothing::Off => "off",
            Smoothing::Low => "low",
            Smoothing::Medium => "medium",
            Smoothing::High => "high",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Smoothing::Off => "Off",
            Smoothing::Low => "Low",
            Smoothing::Medium => "Medium",
            Smoothing::High => "High",
        }
    }

    pub fn parse(value: &str) -> Option<Smoothing> {
        Smoothing::ALL.into_iter().find(|s| s.as_str() == value)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub pressure_enabled: bool,
    pub smoothing: Smoothing,
    /// Start DigiPen when Windows starts.
    pub autostart: bool,
    /// Send crash reports and usage statistics.
    #[serde(rename = "telemetryOptIn")]
    pub telemetry: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            pressure_enabled: true,
            smoothing: Smoothing::Low,
            autostart: true,
            telemetry: false,
        }
    }
}

impl Settings {
    /// Reads settings from JSON; anything missing or invalid falls back to the default.
    pub fn from_json(text: &str) -> Settings {
        let Ok(Value::Object(stored)) = serde_json::from_str::<Value>(text) else {
            return Settings::default();
        };
        let defaults = Settings::default();
        let bool_or =
            |key: &str, default: bool| stored.get(key).and_then(Value::as_bool).unwrap_or(default);
        Settings {
            pressure_enabled: bool_or("pressureEnabled", defaults.pressure_enabled),
            smoothing: stored
                .get("smoothing")
                .and_then(Value::as_str)
                .and_then(Smoothing::parse)
                .unwrap_or(defaults.smoothing),
            autostart: bool_or("autostart", defaults.autostart),
            telemetry: bool_or("telemetryOptIn", defaults.telemetry),
        }
    }

    /// The tool-state keys these settings control.
    pub fn tool_state_patch(&self) -> Map<String, Value> {
        let Value::Object(map) = json!({
            "pressureEnabled": self.pressure_enabled,
            "smoothing": self.smoothing.as_str(),
        }) else {
            unreachable!("json! object literal is always an object");
        };
        map
    }
}

pub struct SettingsStore {
    path: Option<PathBuf>,
    settings: Mutex<Settings>,
}

impl SettingsStore {
    /// Loads settings from disk (defaults if there is no file yet).
    pub fn load(app: &AppHandle) -> SettingsStore {
        let path = app
            .path()
            .app_config_dir()
            .ok()
            .map(|dir| dir.join(FILE_NAME));
        let settings = path
            .as_ref()
            .and_then(|p| fs::read_to_string(p).ok())
            .map(|text| Settings::from_json(&text))
            .unwrap_or_default();
        SettingsStore {
            path,
            settings: Mutex::new(settings),
        }
    }

    pub fn get(&self) -> Settings {
        self.settings.lock().map(|s| s.clone()).unwrap_or_default()
    }

    /// Changes settings and saves them if anything changed. Returns the new settings.
    pub fn update(&self, change: impl FnOnce(&mut Settings)) -> Settings {
        let Ok(mut settings) = self.settings.lock() else {
            return Settings::default();
        };
        let before = settings.clone();
        change(&mut settings);
        if *settings != before {
            self.save(&settings);
        }
        settings.clone()
    }

    fn save(&self, settings: &Settings) {
        let Some(path) = &self.path else { return };
        let result = (|| -> std::io::Result<()> {
            if let Some(dir) = path.parent() {
                fs::create_dir_all(dir)?;
            }
            // Write to a temporary file first so a crash never leaves a half-written file.
            let temp = path.with_extension("json.tmp");
            fs::write(&temp, serde_json::to_vec_pretty(settings)?)?;
            fs::rename(&temp, path)
        })();
        if let Err(err) = result {
            eprintln!("DigiPen: failed to save settings: {err}");
        }
    }
}

/// Keeps the saved settings in sync with tool-state changes (pressure, smoothing).
pub fn on_tool_state(app: &AppHandle, state: &Map<String, Value>) {
    let Some(store) = app.try_state::<SettingsStore>() else {
        return;
    };
    let pressure = state.get("pressureEnabled").and_then(Value::as_bool);
    let smoothing = state
        .get("smoothing")
        .and_then(Value::as_str)
        .and_then(Smoothing::parse);
    store.update(|s| {
        if let Some(pressure) = pressure {
            s.pressure_enabled = pressure;
        }
        if let Some(smoothing) = smoothing {
            s.smoothing = smoothing;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_file_content_gives_defaults() {
        assert_eq!(Settings::from_json(""), Settings::default());
        assert_eq!(Settings::from_json("not json"), Settings::default());
        assert_eq!(Settings::from_json("[1, 2]"), Settings::default());
    }

    #[test]
    fn keeps_valid_values_and_repairs_invalid_ones() {
        let settings = Settings::from_json(
            r#"{ "pressureEnabled": false, "smoothing": "extreme", "telemetry": "yes" }"#,
        );
        assert_eq!(
            settings,
            Settings {
                pressure_enabled: false,
                smoothing: Smoothing::Low,
                autostart: true,
                telemetry: false,
            }
        );
    }

    #[test]
    fn old_default_never_becomes_hidden_consent() {
        assert!(!Settings::from_json(r#"{"telemetry":true}"#).telemetry);
        assert!(Settings::from_json(r#"{"telemetryOptIn":true}"#).telemetry);
    }

    #[test]
    fn round_trips_through_json() {
        let settings = Settings {
            pressure_enabled: false,
            smoothing: Smoothing::High,
            autostart: false,
            telemetry: false,
        };
        let text = serde_json::to_string(&settings).unwrap();
        assert_eq!(Settings::from_json(&text), settings);
    }

    #[test]
    fn exposes_pressure_and_smoothing_to_the_tool_state() {
        let patch = Settings::default().tool_state_patch();
        assert_eq!(patch.get("pressureEnabled"), Some(&Value::Bool(true)));
        assert_eq!(patch.get("smoothing"), Some(&Value::String("low".into())));
    }

    #[test]
    fn smoothing_names_match_the_frontend() {
        for level in Smoothing::ALL {
            assert_eq!(Smoothing::parse(level.as_str()), Some(level));
        }
    }
}
