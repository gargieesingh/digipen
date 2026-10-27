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
    /// Closed from the toolbar: no windows, shortcuts ignored, only the tray icon remains.
    Closed,
}

impl Mode {
    /// Name sent to the WebViews in the `mode-changed` event.
    pub fn as_str(self) -> &'static str {
        match self {
            Mode::PassThrough => "pass-through",
            Mode::Draw(_) => "draw",
            Mode::Closed => "closed",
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
    /// The toolbar's close (✕) button was clicked.
    CloseClicked,
    /// "Show toolbar" was chosen in the tray menu.
    ShowFromTray,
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
    /// Destroy every overlay and the toolbar, discarding all ink and freeing memory.
    DestroyWindows,
    /// Create the overlays and the (hidden) toolbar again.
    CreateWindows,
    /// Turn DigiPen's global shortcuts on or off.
    SetHotkeysEnabled(bool),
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
        let (next, effects) = match (self.mode, intent) {
            (Mode::PassThrough, Intent::HotkeyDraw) => {
                let next = Mode::Draw(Reason::Hotkey);
                (
                    next,
                    vec![
                        Effect::SetClickThrough(false),
                        Effect::ShowToolbar,
                        Effect::EmitModeChanged(next),
                    ],
                )
            }
            (Mode::Draw(_), Intent::Escape) => (
                Mode::PassThrough,
                vec![
                    Effect::SetClickThrough(true),
                    Effect::HideToolbar,
                    Effect::EmitModeChanged(Mode::PassThrough),
                ],
            ),
            (Mode::PassThrough | Mode::Draw(_), Intent::CloseClicked) => (
                Mode::Closed,
                vec![Effect::SetHotkeysEnabled(false), Effect::DestroyWindows],
            ),
            // New windows start in pass-through, so no mode-changed event is needed.
            (Mode::Closed, Intent::ShowFromTray) => (
                Mode::PassThrough,
                vec![Effect::CreateWindows, Effect::SetHotkeysEnabled(true)],
            ),
            (mode, _) => (mode, Vec::new()),
        };
        self.mode = next;
        effects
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
    fn close_destroys_windows_and_disables_shortcuts() {
        for start in [Intent::Escape, Intent::HotkeyDraw] {
            let mut ctl = ModeController::default();
            ctl.handle(start);
            let effects = ctl.handle(Intent::CloseClicked);
            assert_eq!(ctl.mode(), Mode::Closed);
            assert_eq!(
                effects,
                vec![Effect::SetHotkeysEnabled(false), Effect::DestroyWindows]
            );
        }
    }

    #[test]
    fn closed_ignores_shortcuts_until_shown_from_tray() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::CloseClicked);
        assert!(ctl.handle(Intent::HotkeyDraw).is_empty());
        assert!(ctl.handle(Intent::Escape).is_empty());
        assert_eq!(ctl.mode(), Mode::Closed);

        let effects = ctl.handle(Intent::ShowFromTray);
        assert_eq!(ctl.mode(), Mode::PassThrough);
        assert_eq!(
            effects,
            vec![Effect::CreateWindows, Effect::SetHotkeysEnabled(true)]
        );
    }

    #[test]
    fn show_from_tray_does_nothing_while_open() {
        let mut ctl = ModeController::default();
        assert!(ctl.handle(Intent::ShowFromTray).is_empty());
        ctl.handle(Intent::HotkeyDraw);
        assert!(ctl.handle(Intent::ShowFromTray).is_empty());
    }

    #[test]
    fn mode_names_match_the_frontend() {
        assert_eq!(Mode::PassThrough.as_str(), "pass-through");
        assert_eq!(Mode::Draw(Reason::Hotkey).as_str(), "draw");
    }
}
