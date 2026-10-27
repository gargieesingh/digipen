//! The mode state machine: the single source of truth for whether DigiPen is drawing.
//!
//! `ModeController::handle` is pure (no OS calls) so all mode logic is unit-tested.
//! The caller applies the returned effects to real windows.

/// Why draw mode was entered. Decides which input ends it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    /// Ctrl+Shift+D. Ends with Esc.
    Hotkey,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    /// Clicks go to the apps underneath; ink stays visible.
    PassThrough,
    /// Overlays capture pen and mouse input.
    Draw(Reason),
}

impl Mode {
    /// Name sent to the WebViews in the `mode-changed` event.
    pub fn as_str(self) -> &'static str {
        match self {
            Mode::PassThrough => "pass-through",
            Mode::Draw(_) => "draw",
        }
    }
}

/// Something that happened which may change the mode.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Intent {
    /// Ctrl+Shift+D was pressed.
    HotkeyDraw,
    /// Esc was pressed.
    Escape,
}

/// What must happen in the real world after a mode change.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Effect {
    /// Make every overlay click-through (true) or input-capturing (false).
    SetClickThrough(bool),
    /// Show the toolbar at the top of the monitor the cursor is on.
    ShowToolbar,
    /// Fade out and hide the toolbar.
    HideToolbar,
    /// Tell all WebViews the new mode.
    EmitModeChanged(Mode),
}

#[derive(Debug)]
pub struct ModeController {
    mode: Mode,
}

impl Default for ModeController {
    fn default() -> Self {
        Self {
            mode: Mode::PassThrough,
        }
    }
}

impl ModeController {
    #[cfg(test)]
    pub fn mode(&self) -> Mode {
        self.mode
    }

    /// Applies an intent and returns the effects needed to reach the new mode.
    /// Returns no effects when the intent does not change the mode.
    pub fn handle(&mut self, intent: Intent) -> Vec<Effect> {
        let next = match (self.mode, intent) {
            (Mode::PassThrough, Intent::HotkeyDraw) => Mode::Draw(Reason::Hotkey),
            (Mode::Draw(_), Intent::Escape) => Mode::PassThrough,
            (mode, _) => mode,
        };
        if next == self.mode {
            return Vec::new();
        }
        self.mode = next;
        let drawing = matches!(next, Mode::Draw(_));
        vec![
            Effect::SetClickThrough(!drawing),
            if drawing {
                Effect::ShowToolbar
            } else {
                Effect::HideToolbar
            },
            Effect::EmitModeChanged(next),
        ]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starts_in_pass_through() {
        assert_eq!(ModeController::default().mode(), Mode::PassThrough);
    }

    #[test]
    fn hotkey_enters_draw_mode_captures_input_and_shows_toolbar() {
        let mut ctl = ModeController::default();
        let effects = ctl.handle(Intent::HotkeyDraw);
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Hotkey));
        assert_eq!(
            effects,
            vec![
                Effect::SetClickThrough(false),
                Effect::ShowToolbar,
                Effect::EmitModeChanged(Mode::Draw(Reason::Hotkey)),
            ]
        );
    }

    #[test]
    fn escape_returns_to_pass_through_and_hides_toolbar() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::HotkeyDraw);
        let effects = ctl.handle(Intent::Escape);
        assert_eq!(ctl.mode(), Mode::PassThrough);
        assert_eq!(
            effects,
            vec![
                Effect::SetClickThrough(true),
                Effect::HideToolbar,
                Effect::EmitModeChanged(Mode::PassThrough),
            ]
        );
    }

    #[test]
    fn repeated_intents_do_nothing() {
        let mut ctl = ModeController::default();
        assert!(ctl.handle(Intent::Escape).is_empty());
        ctl.handle(Intent::HotkeyDraw);
        assert!(ctl.handle(Intent::HotkeyDraw).is_empty());
    }

    #[test]
    fn mode_names_match_the_frontend() {
        assert_eq!(Mode::PassThrough.as_str(), "pass-through");
        assert_eq!(Mode::Draw(Reason::Hotkey).as_str(), "draw");
    }
}
