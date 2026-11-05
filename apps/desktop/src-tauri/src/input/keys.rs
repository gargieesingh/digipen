//! Platform-neutral matching of key events to DigiPen shortcuts.
#![cfg_attr(not(windows), allow(dead_code))]

use crate::mode::Intent;

pub const VK_D: u32 = 0x44;
pub const VK_ESCAPE: u32 = 0x1B;
pub const VK_MENU: u32 = 0x12;
pub const VK_LMENU: u32 = 0xA4;
pub const VK_RMENU: u32 = 0xA5;
pub const VK_DELETE: u32 = 0x2E;
pub const VK_BACK: u32 = 0x08;
pub const VK_SHIFT: u32 = 0x10;
pub const VK_LSHIFT: u32 = 0xA0;
pub const VK_RSHIFT: u32 = 0xA1;

fn is_alt(vk: u32) -> bool {
    matches!(vk, VK_MENU | VK_LMENU | VK_RMENU)
}

fn is_shift(vk: u32) -> bool {
    matches!(vk, VK_SHIFT | VK_LSHIFT | VK_RSHIFT)
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Modifiers {
    pub ctrl: bool,
    pub shift: bool,
    pub alt: bool,
    pub win: bool,
}

/// Keys DigiPen currently takes for itself (they never reach apps while captured).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Captures {
    /// Esc: in draw mode.
    pub escape: bool,
    /// Delete/Backspace: in draw mode while something is selected.
    pub delete: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct KeyDecision {
    /// Intent to send to the mode controller, if any.
    pub intent: Option<Intent>,
    /// Whether to stop the key from reaching other apps.
    pub swallow: bool,
}

impl KeyDecision {
    fn notify(intent: Intent) -> Self {
        Self {
            intent: Some(intent),
            swallow: false,
        }
    }
}

/// Decides what each key event means for DigiPen. Keeps track of Alt so that holding Alt
/// alone can mean "draw", while Alt+anything stays a normal shortcut.
#[derive(Debug, Default)]
pub struct KeyTracker {
    shift_down: bool,
    alt_down: bool,
    /// Another key was pressed while Alt was down (Alt+Tab…), or Alt was pressed together
    /// with another modifier (Ctrl+Alt, AltGr…): this Alt press is not a draw gesture.
    alt_combo: bool,
}

impl KeyTracker {
    pub const fn new() -> Self {
        Self {
            shift_down: false,
            alt_down: false,
            alt_combo: false,
        }
    }

    /// - Ctrl+Shift+D (exactly those modifiers) enters draw mode and is swallowed.
    /// - Esc exits draw mode; it is swallowed only while DigiPen captures it, so in
    ///   pass-through mode Esc keeps working normally in every app.
    /// - Delete/Backspace delete the selection while captured.
    /// - Alt alone reports AltDown/AltUp; any other key while Alt is held reports AltCombo.
    ///   Alt itself is never swallowed, so Alt shortcuts keep working.
    pub fn observe(
        &mut self,
        vk: u32,
        down: bool,
        mods: Modifiers,
        captures: Captures,
    ) -> KeyDecision {
        if is_alt(vk) {
            return self.observe_alt(down, mods);
        }
        if is_shift(vk) {
            // Shift is never swallowed.
            if down == self.shift_down {
                return KeyDecision::default(); // Auto-repeat.
            }
            self.shift_down = down;
            // Alt+Shift (keyboard layout switch) is an Alt shortcut, not a draw gesture.
            if down && self.alt_down && !std::mem::replace(&mut self.alt_combo, true) {
                return KeyDecision::notify(Intent::AltCombo);
            }
            return KeyDecision::notify(Intent::ShiftChanged(down));
        }
        let combo = down && self.alt_down && !std::mem::replace(&mut self.alt_combo, true);
        match vk {
            VK_D if down && mods.ctrl && mods.shift && !mods.alt && !mods.win => KeyDecision {
                intent: Some(Intent::HotkeyDraw),
                swallow: true,
            },
            VK_ESCAPE if captures.escape => KeyDecision {
                intent: down.then_some(Intent::Escape),
                swallow: true,
            },
            VK_DELETE | VK_BACK if captures.delete => KeyDecision {
                intent: down.then_some(Intent::DeleteSelection),
                swallow: true,
            },
            _ if combo => KeyDecision::notify(Intent::AltCombo),
            _ => KeyDecision::default(),
        }
    }

    fn observe_alt(&mut self, down: bool, mods: Modifiers) -> KeyDecision {
        if down {
            if self.alt_down {
                return KeyDecision::default(); // Auto-repeat while held.
            }
            self.alt_down = true;
            self.alt_combo = mods.ctrl || mods.shift || mods.win;
            if self.alt_combo {
                KeyDecision::default()
            } else {
                KeyDecision::notify(Intent::AltDown)
            }
        } else if std::mem::take(&mut self.alt_down) {
            KeyDecision::notify(Intent::AltUp)
        } else {
            KeyDecision::default()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NONE: Modifiers = Modifiers {
        ctrl: false,
        shift: false,
        alt: false,
        win: false,
    };
    const NO_CAPTURE: Captures = Captures {
        escape: false,
        delete: false,
    };
    const ESC: Captures = Captures {
        escape: true,
        delete: false,
    };

    const CTRL_SHIFT: Modifiers = Modifiers {
        ctrl: true,
        shift: true,
        ..NONE
    };

    #[test]
    fn ctrl_shift_d_enters_draw_mode() {
        let decision = KeyTracker::new().observe(VK_D, true, CTRL_SHIFT, NO_CAPTURE);
        assert_eq!(decision.intent, Some(Intent::HotkeyDraw));
        assert!(decision.swallow);
    }

    #[test]
    fn d_with_other_modifiers_is_ignored() {
        let mut keys = KeyTracker::new();
        assert_eq!(
            keys.observe(VK_D, true, NONE, NO_CAPTURE),
            KeyDecision::default()
        );
        let with_alt = Modifiers {
            alt: true,
            ..CTRL_SHIFT
        };
        assert_eq!(
            keys.observe(VK_D, true, with_alt, NO_CAPTURE),
            KeyDecision::default()
        );
        let ctrl_only = Modifiers {
            shift: false,
            ..CTRL_SHIFT
        };
        assert_eq!(
            keys.observe(VK_D, true, ctrl_only, NO_CAPTURE),
            KeyDecision::default()
        );
    }

    #[test]
    fn escape_passes_through_when_not_captured() {
        let decision = KeyTracker::new().observe(VK_ESCAPE, true, NONE, NO_CAPTURE);
        assert_eq!(decision, KeyDecision::default());
    }

    #[test]
    fn escape_is_swallowed_in_draw_mode() {
        let mut keys = KeyTracker::new();
        let down = keys.observe(VK_ESCAPE, true, NONE, ESC);
        assert_eq!(down.intent, Some(Intent::Escape));
        assert!(down.swallow);
        let up = keys.observe(VK_ESCAPE, false, NONE, ESC);
        assert_eq!(up.intent, None);
        assert!(up.swallow);
    }

    #[test]
    fn alt_alone_reports_down_and_up_once() {
        let mut keys = KeyTracker::new();
        for vk in [VK_MENU, VK_LMENU, VK_RMENU] {
            assert_eq!(
                keys.observe(vk, true, NONE, NO_CAPTURE),
                KeyDecision::notify(Intent::AltDown)
            );
            // Auto-repeat.
            assert_eq!(
                keys.observe(vk, true, NONE, NO_CAPTURE),
                KeyDecision::default()
            );
            assert_eq!(
                keys.observe(vk, false, NONE, NO_CAPTURE),
                KeyDecision::notify(Intent::AltUp)
            );
        }
    }

    #[test]
    fn another_key_while_alt_is_held_is_a_combo() {
        let mut keys = KeyTracker::new();
        keys.observe(VK_LMENU, true, NONE, NO_CAPTURE);
        const VK_TAB: u32 = 0x09;
        assert_eq!(
            keys.observe(VK_TAB, true, NONE, NO_CAPTURE),
            KeyDecision::notify(Intent::AltCombo)
        );
        // Reported once.
        assert_eq!(
            keys.observe(VK_TAB, true, NONE, NO_CAPTURE),
            KeyDecision::default()
        );
        assert_eq!(
            keys.observe(VK_LMENU, false, NONE, NO_CAPTURE),
            KeyDecision::notify(Intent::AltUp)
        );
        // A fresh Alt press is a new gesture.
        assert_eq!(
            keys.observe(VK_LMENU, true, NONE, NO_CAPTURE),
            KeyDecision::notify(Intent::AltDown)
        );
    }

    #[test]
    fn alt_with_other_modifiers_is_never_a_draw_gesture() {
        let mut keys = KeyTracker::new();
        // Ctrl+Alt / AltGr.
        let ctrl = Modifiers { ctrl: true, ..NONE };
        assert_eq!(
            keys.observe(VK_RMENU, true, ctrl, NO_CAPTURE),
            KeyDecision::default()
        );
        const VK_E: u32 = 0x45;
        assert_eq!(
            keys.observe(VK_E, true, ctrl, NO_CAPTURE),
            KeyDecision::default()
        );
        // Releasing still reports AltUp so a stale draw gesture can never linger.
        assert_eq!(
            keys.observe(VK_RMENU, false, NONE, NO_CAPTURE),
            KeyDecision::notify(Intent::AltUp)
        );
    }

    #[test]
    fn escape_while_alt_drawing_exits() {
        let mut keys = KeyTracker::new();
        keys.observe(VK_LMENU, true, NONE, NO_CAPTURE);
        let decision = keys.observe(VK_ESCAPE, true, NONE, ESC);
        assert_eq!(decision.intent, Some(Intent::Escape));
        assert!(decision.swallow);
    }

    #[test]
    fn reports_shift_changes_once() {
        let mut keys = KeyTracker::new();
        assert_eq!(
            keys.observe(VK_LSHIFT, true, NONE, NO_CAPTURE),
            KeyDecision::notify(Intent::ShiftChanged(true))
        );
        assert_eq!(
            keys.observe(VK_LSHIFT, true, NONE, NO_CAPTURE),
            KeyDecision::default()
        );
        assert_eq!(
            keys.observe(VK_LSHIFT, false, NONE, NO_CAPTURE),
            KeyDecision::notify(Intent::ShiftChanged(false))
        );
    }

    #[test]
    fn alt_shift_is_a_combo() {
        let mut keys = KeyTracker::new();
        keys.observe(VK_LMENU, true, NONE, NO_CAPTURE);
        assert_eq!(
            keys.observe(VK_LSHIFT, true, NONE, NO_CAPTURE),
            KeyDecision::notify(Intent::AltCombo)
        );
    }

    #[test]
    fn delete_and_backspace_delete_the_selection_only_when_captured() {
        let mut keys = KeyTracker::new();
        let captured = Captures {
            escape: true,
            delete: true,
        };
        for vk in [VK_DELETE, VK_BACK] {
            assert_eq!(keys.observe(vk, true, NONE, ESC), KeyDecision::default());
            let down = keys.observe(vk, true, NONE, captured);
            assert_eq!(down.intent, Some(Intent::DeleteSelection));
            assert!(down.swallow);
            let up = keys.observe(vk, false, NONE, captured);
            assert_eq!(up.intent, None);
            assert!(up.swallow);
        }
    }

    #[test]
    fn stray_alt_up_is_ignored() {
        let mut keys = KeyTracker::new();
        assert_eq!(
            keys.observe(VK_LMENU, false, NONE, NO_CAPTURE),
            KeyDecision::default()
        );
    }
}
