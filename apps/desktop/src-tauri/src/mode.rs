//! The mode state machine: the single source of truth for whether DigiPen is drawing.
//!
//! `ModeController::handle` is pure (no OS calls) so all mode logic is unit-tested.
//! The caller applies the returned effects to real windows.

/// Why draw mode was entered. Decides which input ends it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    /// Ctrl+Shift+D. Ends with Esc.
    Hotkey,
    /// The pen came near the screen. Ends when the mouse or touchpad is used, or with Esc.
    Pen,
    /// Alt is held down on its own. Ends when Alt is released or another key is pressed.
    Alt,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    /// Clicks go to the apps underneath; ink stays visible.
    PassThrough,
    /// Overlays capture pen and mouse input.
    Draw(Reason),
    /// Closed from the toolbar: no windows or ink; a new pen session or shortcut reopens it.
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
    /// The pen is near the screen (hovering or touching).
    PenSeen,
    /// The mouse or touchpad was used.
    MouseSeen,
    /// Alt was pressed on its own (the hold timer starts).
    AltDown,
    /// Alt has been held on its own long enough to mean "draw".
    AltHold,
    /// Another key was pressed while Alt was held (Alt+Tab…).
    AltCombo,
    /// Alt was released.
    AltUp,
    /// Delete or Backspace was pressed while something is selected in draw mode.
    DeleteSelection,
    /// Shift was pressed (true) or released (false). Only forwarded to the overlays, which
    /// use it to constrain shapes even when pointer events do not report Shift.
    ShiftChanged(bool),
    /// A stroke (or other drag) started on an overlay.
    StrokeStarted,
    /// The stroke ended (pen or mouse button released).
    StrokeEnded,
    /// The toolbar's close (✕) button was clicked.
    CloseClicked,
    /// "Show toolbar" was chosen in the tray menu: open DigiPen in draw mode.
    ShowFromTray,
    /// "Hide toolbar" was chosen in the tray menu: back to pass-through.
    HideFromTray,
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
    /// Alt is being used to draw: stop its release from opening the app's menu bar.
    SuppressAltMenu,
}

#[derive(Debug)]
pub struct ModeController {
    mode: Mode,
    /// A stroke is in progress: mode changes wait until it ends so it is never cut short.
    stroke_active: bool,
    /// Leaving draw mode was requested during a stroke.
    exit_pending: bool,
}

impl Default for ModeController {
    fn default() -> Self {
        Self {
            mode: Mode::PassThrough,
            stroke_active: false,
            exit_pending: false,
        }
    }
}

impl ModeController {
    pub fn mode(&self) -> Mode {
        self.mode
    }

    /// Applies an intent and returns the effects needed to reach the new mode.
    /// Returns no effects when the intent does not change the mode.
    pub fn handle(&mut self, intent: Intent) -> Vec<Effect> {
        match (self.mode, intent) {
            (Mode::Closed, Intent::ShowFromTray | Intent::HotkeyDraw | Intent::PenSeen) => {
                let mut effects = vec![Effect::CreateWindows, Effect::SetHotkeysEnabled(true)];
                let reason = if intent == Intent::PenSeen {
                    Reason::Pen
                } else {
                    Reason::Hotkey
                };
                effects.extend(self.enter_draw(reason));
                effects
            }
            (Mode::Closed, _) => Vec::new(),
            (_, Intent::CloseClicked) => {
                self.mode = Mode::Closed;
                self.stroke_active = false;
                self.exit_pending = false;
                vec![Effect::SetHotkeysEnabled(false), Effect::DestroyWindows]
            }

            (Mode::PassThrough, Intent::HotkeyDraw | Intent::ShowFromTray) => {
                self.enter_draw(Reason::Hotkey)
            }
            (Mode::PassThrough, Intent::PenSeen) => self.enter_draw(Reason::Pen),
            (Mode::PassThrough, Intent::AltHold) => {
                let mut effects = self.enter_draw(Reason::Alt);
                effects.push(Effect::SuppressAltMenu);
                effects
            }

            (Mode::Draw(_), Intent::Escape | Intent::HideFromTray) => self.request_exit(),
            (Mode::Draw(Reason::Pen), Intent::MouseSeen) => self.request_exit(),
            // A pen used after the manual shortcut starts automatic device switching.
            // Renewed pen input also cancels a deferred mouse exit.
            (Mode::Draw(Reason::Hotkey | Reason::Pen), Intent::PenSeen) => {
                self.exit_pending = false;
                if self.mode == Mode::Draw(Reason::Hotkey) {
                    self.mode = Mode::Draw(Reason::Pen);
                    vec![Effect::EmitModeChanged(self.mode)]
                } else {
                    Vec::new()
                }
            }
            (Mode::Draw(Reason::Alt), Intent::AltUp | Intent::AltCombo) => self.request_exit(),

            (Mode::Draw(_), Intent::StrokeStarted) => {
                self.stroke_active = true;
                Vec::new()
            }
            (_, Intent::StrokeEnded) => {
                self.stroke_active = false;
                if std::mem::take(&mut self.exit_pending) && matches!(self.mode, Mode::Draw(_)) {
                    self.exit_draw()
                } else {
                    Vec::new()
                }
            }

            _ => Vec::new(),
        }
    }

    fn enter_draw(&mut self, reason: Reason) -> Vec<Effect> {
        let next = Mode::Draw(reason);
        self.mode = next;
        self.exit_pending = false;
        vec![
            Effect::SetClickThrough(false),
            Effect::ShowToolbar,
            Effect::EmitModeChanged(next),
        ]
    }

    fn request_exit(&mut self) -> Vec<Effect> {
        if self.stroke_active {
            self.exit_pending = true;
            Vec::new()
        } else {
            self.exit_draw()
        }
    }

    fn exit_draw(&mut self) -> Vec<Effect> {
        self.mode = Mode::PassThrough;
        vec![
            Effect::SetClickThrough(true),
            Effect::HideToolbar,
            Effect::EmitModeChanged(Mode::PassThrough),
        ]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ENTER_HOTKEY: [Effect; 3] = [
        Effect::SetClickThrough(false),
        Effect::ShowToolbar,
        Effect::EmitModeChanged(Mode::Draw(Reason::Hotkey)),
    ];
    const EXIT: [Effect; 3] = [
        Effect::SetClickThrough(true),
        Effect::HideToolbar,
        Effect::EmitModeChanged(Mode::PassThrough),
    ];

    #[test]
    fn starts_in_pass_through() {
        assert_eq!(ModeController::default().mode(), Mode::PassThrough);
    }

    #[test]
    fn hotkey_enters_draw_mode_captures_input_and_shows_toolbar() {
        let mut ctl = ModeController::default();
        assert_eq!(ctl.handle(Intent::HotkeyDraw), ENTER_HOTKEY);
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Hotkey));
    }

    #[test]
    fn escape_returns_to_pass_through_and_hides_toolbar() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::HotkeyDraw);
        assert_eq!(ctl.handle(Intent::Escape), EXIT);
        assert_eq!(ctl.mode(), Mode::PassThrough);
    }

    #[test]
    fn repeated_intents_do_nothing() {
        let mut ctl = ModeController::default();
        assert!(ctl.handle(Intent::Escape).is_empty());
        assert!(ctl.handle(Intent::MouseSeen).is_empty());
        ctl.handle(Intent::HotkeyDraw);
        assert!(ctl.handle(Intent::HotkeyDraw).is_empty());
        assert_eq!(
            ctl.handle(Intent::PenSeen),
            vec![Effect::EmitModeChanged(Mode::Draw(Reason::Pen))]
        );
        assert!(ctl.handle(Intent::PenSeen).is_empty());
    }

    #[test]
    fn pen_enters_draw_mode_and_mouse_leaves_it() {
        let mut ctl = ModeController::default();
        let effects = ctl.handle(Intent::PenSeen);
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Pen));
        assert_eq!(effects[2], Effect::EmitModeChanged(Mode::Draw(Reason::Pen)));
        assert_eq!(ctl.handle(Intent::MouseSeen), EXIT);
        assert_eq!(ctl.mode(), Mode::PassThrough);
    }

    #[test]
    fn mouse_does_not_end_hotkey_draw_mode() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::HotkeyDraw);
        assert!(ctl.handle(Intent::MouseSeen).is_empty());
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Hotkey));
    }

    #[test]
    fn holding_alt_draws_until_released() {
        let mut ctl = ModeController::default();
        assert!(ctl.handle(Intent::AltDown).is_empty());
        let effects = ctl.handle(Intent::AltHold);
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Alt));
        assert_eq!(effects.last(), Some(&Effect::SuppressAltMenu));
        assert_eq!(ctl.handle(Intent::AltUp), EXIT);
    }

    #[test]
    fn alt_combo_leaves_alt_draw_mode() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::AltHold);
        assert_eq!(ctl.handle(Intent::AltCombo), EXIT);
    }

    #[test]
    fn alt_does_not_end_other_draw_modes() {
        for start in [Intent::HotkeyDraw, Intent::PenSeen] {
            let mut ctl = ModeController::default();
            ctl.handle(start);
            assert!(ctl.handle(Intent::AltHold).is_empty());
            assert!(ctl.handle(Intent::AltUp).is_empty());
            assert!(ctl.handle(Intent::AltCombo).is_empty());
            assert!(matches!(ctl.mode(), Mode::Draw(_)));
        }
    }

    #[test]
    fn releasing_alt_mid_stroke_finishes_the_stroke_first() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::AltHold);
        ctl.handle(Intent::StrokeStarted);
        assert!(ctl.handle(Intent::AltUp).is_empty());
        assert_eq!(ctl.handle(Intent::StrokeEnded), EXIT);
    }

    #[test]
    fn leaving_draw_mode_waits_for_the_stroke_to_end() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::HotkeyDraw);
        ctl.handle(Intent::StrokeStarted);
        assert!(ctl.handle(Intent::Escape).is_empty());
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Hotkey));
        assert_eq!(ctl.handle(Intent::StrokeEnded), EXIT);
        assert_eq!(ctl.mode(), Mode::PassThrough);
    }

    #[test]
    fn stroke_end_without_pending_exit_keeps_drawing() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::PenSeen);
        ctl.handle(Intent::StrokeStarted);
        assert!(ctl.handle(Intent::StrokeEnded).is_empty());
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Pen));
        // The next exit applies immediately.
        assert_eq!(ctl.handle(Intent::MouseSeen), EXIT);
    }

    #[test]
    fn close_destroys_windows_and_disables_shortcuts() {
        for start in [Intent::Escape, Intent::HotkeyDraw, Intent::PenSeen] {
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
    fn closed_ignores_unrelated_intents_until_reopened() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::CloseClicked);
        for intent in [
            Intent::Escape,
            Intent::MouseSeen,
            Intent::StrokeStarted,
            Intent::StrokeEnded,
            Intent::CloseClicked,
            Intent::HideFromTray,
        ] {
            assert!(ctl.handle(intent).is_empty(), "{intent:?}");
            assert_eq!(ctl.mode(), Mode::Closed);
        }
        let effects = ctl.handle(Intent::ShowFromTray);
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Hotkey));
        let mut expected = vec![Effect::CreateWindows, Effect::SetHotkeysEnabled(true)];
        expected.extend(ENTER_HOTKEY);
        assert_eq!(effects, expected);
    }

    #[test]
    fn pen_can_reopen_after_close_and_switch_devices_without_destroying_ink() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::PenSeen);
        ctl.handle(Intent::CloseClicked);
        let effects = ctl.handle(Intent::PenSeen);
        assert_eq!(effects[0], Effect::CreateWindows);
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Pen));
        assert_eq!(ctl.handle(Intent::MouseSeen), EXIT);
        let resumed = ctl.handle(Intent::PenSeen);
        assert!(!resumed.contains(&Effect::CreateWindows));
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Pen));
    }

    #[test]
    fn pen_switches_manual_draw_to_automatic_draw() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::HotkeyDraw);
        ctl.handle(Intent::PenSeen);
        assert_eq!(ctl.handle(Intent::MouseSeen), EXIT);
    }

    #[test]
    fn renewed_pen_input_cancels_deferred_mouse_exit() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::PenSeen);
        ctl.handle(Intent::StrokeStarted);
        ctl.handle(Intent::MouseSeen);
        ctl.handle(Intent::PenSeen);
        assert!(ctl.handle(Intent::StrokeEnded).is_empty());
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Pen));
    }

    #[test]
    fn show_from_tray_enters_draw_mode_while_open() {
        let mut ctl = ModeController::default();
        assert_eq!(ctl.handle(Intent::ShowFromTray), ENTER_HOTKEY);
        // Already drawing: nothing to do.
        assert!(ctl.handle(Intent::ShowFromTray).is_empty());
    }

    #[test]
    fn hide_from_tray_returns_to_pass_through() {
        let mut ctl = ModeController::default();
        assert!(ctl.handle(Intent::HideFromTray).is_empty());
        ctl.handle(Intent::PenSeen);
        assert_eq!(ctl.handle(Intent::HideFromTray), EXIT);
    }

    #[test]
    fn mode_names_match_the_frontend() {
        assert_eq!(Mode::PassThrough.as_str(), "pass-through");
        assert_eq!(Mode::Draw(Reason::Hotkey).as_str(), "draw");
        assert_eq!(Mode::Draw(Reason::Pen).as_str(), "draw");
    }

    #[test]
    fn five_hundred_pen_mouse_cycles_preserve_overlay_windows() {
        let mut ctl = ModeController::default();
        let enter_pen = [
            Effect::SetClickThrough(false),
            Effect::ShowToolbar,
            Effect::EmitModeChanged(Mode::Draw(Reason::Pen)),
        ];
        for cycle in 0..500 {
            assert_eq!(ctl.handle(Intent::PenSeen), enter_pen, "cycle {cycle}");
            assert!(ctl.handle(Intent::PenSeen).is_empty());
            assert!(ctl.handle(Intent::StrokeStarted).is_empty());
            assert!(ctl.handle(Intent::StrokeEnded).is_empty());
            // No destroy or recreate effects: ink and undo history remain intact.
            assert_eq!(ctl.handle(Intent::MouseSeen), EXIT, "cycle {cycle}");
            assert!(ctl.handle(Intent::MouseSeen).is_empty());
            assert_eq!(ctl.mode(), Mode::PassThrough);
        }
    }

    #[test]
    fn repeated_close_and_pen_reopen_restores_toolbar_and_capture() {
        let mut ctl = ModeController::default();
        for cycle in 0..100 {
            ctl.handle(Intent::PenSeen);
            assert_eq!(
                ctl.handle(Intent::CloseClicked),
                vec![Effect::SetHotkeysEnabled(false), Effect::DestroyWindows]
            );
            assert!(ctl.handle(Intent::MouseSeen).is_empty());
            assert_eq!(
                ctl.handle(Intent::PenSeen),
                vec![
                    Effect::CreateWindows,
                    Effect::SetHotkeysEnabled(true),
                    Effect::SetClickThrough(false),
                    Effect::ShowToolbar,
                    Effect::EmitModeChanged(Mode::Draw(Reason::Pen)),
                ],
                "cycle {cycle}"
            );
            assert_eq!(ctl.handle(Intent::MouseSeen), EXIT);
        }
    }

    #[test]
    fn mouse_during_stroke_releases_capture_once_stroke_finishes() {
        let mut ctl = ModeController::default();
        ctl.handle(Intent::PenSeen);
        ctl.handle(Intent::StrokeStarted);
        for _ in 0..100 {
            assert!(ctl.handle(Intent::MouseSeen).is_empty());
        }
        assert_eq!(ctl.mode(), Mode::Draw(Reason::Pen));
        assert_eq!(ctl.handle(Intent::StrokeEnded), EXIT);
        assert!(ctl.handle(Intent::StrokeEnded).is_empty());
        assert_eq!(ctl.mode(), Mode::PassThrough);
        assert_eq!(ctl.handle(Intent::PenSeen)[1], Effect::ShowToolbar);
    }
}
